import express from "express";
import JSZip from "jszip";
import mammoth from "mammoth";
import MarkdownIt from "markdown-it";
import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import { getDocument as getPdfDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const ARCHIVE_DIR = path.resolve(process.env.RESUME_ATLAS_ARCHIVE_DIR?.trim() || path.resolve(APP_DIR, ".."));
const RESEARCH_DIR = path.join(APP_DIR, "research");
const APP_ID = "resume-atlas";
const PREFERRED_PORT = Number(process.env.RESUME_ATLAS_PORT || process.env.PORT || 4173);
const SUPPORTED_EXTENSIONS = new Set([".docx", ".pdf", ".md"]);
const IGNORED_DIRECTORIES = new Set([".git", "node_modules", "resume-browser"]);
const md = new MarkdownIt({ html: false, linkify: true, typographer: true });
const app = express();
const pdfPreviewCache = new Map();

function pdfLinkCandidates(text) {
  const pattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:https?:\/\/|www\.)[^\s<>{}\[\]"']+|(?<![@\w])(?:[A-Z0-9-]+\.)+(?:com|ca|org|net|io|dev|edu)(?:\/[^\s<>{}\[\]"']*)?|(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/gi;
  return [...text.matchAll(pattern)].flatMap((match) => {
    const visibleText = match[0].replace(/[),.;:!?\]}]+$/g, "");
    if (!visibleText) return [];
    let target;
    if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(visibleText)) {
      target = `mailto:${visibleText}`;
    } else if (/^(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}$/.test(visibleText)) {
      const digits = visibleText.replace(/\D/g, "");
      target = `tel:${digits.length === 10 ? "+1" : "+"}${digits}`;
    } else {
      target = /^(?:https?:\/\/)/i.test(visibleText) ? visibleText : `https://${visibleText}`;
    }
    return [{ index: match.index, length: visibleText.length, target }];
  });
}

function addPdfLinkAnnotation(pdfDocument, page, rectangle, target) {
  const action = pdfDocument.context.obj({
    Type: PDFName.of("Action"),
    S: PDFName.of("URI"),
    URI: PDFString.of(target),
  });
  const annotation = pdfDocument.context.obj({
    Type: PDFName.of("Annot"),
    Subtype: PDFName.of("Link"),
    Rect: rectangle,
    Border: [0, 0, 0],
    H: PDFName.of("I"),
    A: action,
  });
  page.node.addAnnot(pdfDocument.context.register(annotation));
}

async function createLinkedPdfPreview(resolved) {
  const fileStats = await fs.stat(resolved);
  const cached = pdfPreviewCache.get(resolved);
  if (cached?.mtimeMs === fileStats.mtimeMs && cached?.size === fileStats.size) return cached;

  const source = await fs.readFile(resolved);
  const loadingTask = getPdfDocument({ data: new Uint8Array(source), disableWorker: true, useSystemFonts: true, verbosity: 0 });
  const sourceDocument = await loadingTask.promise;
  const previewDocument = await PDFDocument.load(source, { ignoreEncryption: true, updateMetadata: false });
  const previewPages = previewDocument.getPages();
  let addedLinks = 0;

  try {
    for (let pageIndex = 0; pageIndex < sourceDocument.numPages; pageIndex += 1) {
      const sourcePage = await sourceDocument.getPage(pageIndex + 1);
      const [textContent, annotations] = await Promise.all([sourcePage.getTextContent(), sourcePage.getAnnotations()]);
      const existingTargets = new Set(annotations.map((annotation) => annotation.url || annotation.unsafeUrl).filter(Boolean).map((target) => target.toLowerCase()));
      const previewPage = previewPages[pageIndex];

      for (const item of textContent.items) {
        if (!item.str || !item.transform || !item.width || Math.abs(item.transform[1]) > 0.01 || Math.abs(item.transform[2]) > 0.01) continue;
        const height = Math.max(4, item.height || Math.abs(item.transform[3]) || 10);
        for (const candidate of pdfLinkCandidates(item.str)) {
          if (existingTargets.has(candidate.target.toLowerCase())) continue;
          const startRatio = candidate.index / item.str.length;
          const widthRatio = candidate.length / item.str.length;
          const x1 = item.transform[4] + item.width * startRatio;
          const y1 = item.transform[5] - height * 0.22;
          const x2 = x1 + Math.max(8, item.width * widthRatio);
          const y2 = y1 + height * 1.15;
          addPdfLinkAnnotation(previewDocument, previewPage, [x1, y1, x2, y2], candidate.target);
          existingTargets.add(candidate.target.toLowerCase());
          addedLinks += 1;
        }
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  const result = {
    mtimeMs: fileStats.mtimeMs,
    size: fileStats.size,
    addedLinks,
    buffer: addedLinks ? Buffer.from(await previewDocument.save({ useObjectStreams: false })) : source,
  };
  pdfPreviewCache.delete(resolved);
  pdfPreviewCache.set(resolved, result);
  if (pdfPreviewCache.size > 8) pdfPreviewCache.delete(pdfPreviewCache.keys().next().value);
  return result;
}

function openNormalFirefox(url) {
  const candidates = process.platform === "win32"
    ? [
        process.env.FIREFOX_PATH,
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Mozilla Firefox", "firefox.exe"),
        process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "Mozilla Firefox", "firefox.exe"),
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Mozilla Firefox", "firefox.exe"),
      ]
    : [process.env.FIREFOX_PATH, process.platform === "darwin" ? "/Applications/Firefox.app/Contents/MacOS/firefox" : "firefox"];
  const executable = candidates.filter(Boolean).find((candidate) => candidate === "firefox" || existsSync(candidate));
  if (!executable) {
    console.warn("Firefox was not found. Set FIREFOX_PATH or open the URL shown below manually.");
    return;
  }
  const firefox = spawn(executable, ["-new-window", url], { detached: true, stdio: "ignore" });
  firefox.unref();
}

const CATEGORY_RULES = [
  ["Software & QA", /software|developer|programmer|java|technical|\bqa\b|tester|backend|engineer/i],
  ["Retail & Customer Service", /retail|customer|\bcsr\b|apple|lululemon|service attendant|sales/i],
  ["Teaching & Tutoring", /tutor|teacher|educator|teaching|instructor/i],
  ["Trades & Labour", /trade|landscap|construction|labour|labor|asbestos|iupat|ifstc/i],
  ["Technical Support", /tech support|technical support|help.?desk|support analyst/i],
  ["Administration", /admin|assistant|office|coordinator/i],
  ["Audiovisual & Creative", /audiovisual|audio.?visual|modeling|visualization|graphics|metasurface/i],
  ["Product & Leadership", /product manager|\bceo\b|leadership|management/i],
];

function encodeId(relativePath) {
  return Buffer.from(relativePath, "utf8").toString("base64url");
}

function decodeId(id) {
  return Buffer.from(id, "base64url").toString("utf8");
}

function safeArchivePath(id) {
  const relativePath = decodeId(id);
  const resolved = path.resolve(ARCHIVE_DIR, relativePath);
  const root = `${ARCHIVE_DIR}${path.sep}`;
  if (!resolved.startsWith(root) || resolved.startsWith(`${APP_DIR}${path.sep}`)) {
    throw new Error("Invalid archive path");
  }
  return { relativePath, resolved };
}

function safeResearchPath(id) {
  const relativePath = decodeId(id);
  const resolved = path.resolve(RESEARCH_DIR, relativePath);
  if (!resolved.startsWith(`${RESEARCH_DIR}${path.sep}`) || path.extname(resolved).toLowerCase() !== ".md") {
    throw new Error("Invalid research path");
  }
  return { relativePath, resolved };
}

function cssSizeToPixels(value, unit) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return unit.toLowerCase() === "pt" ? numeric * 96 / 72 : numeric;
}

async function extractDocxImageDimensions(resolved) {
  const archive = await JSZip.loadAsync(await fs.readFile(resolved));
  const documentEntry = archive.file("word/document.xml");
  if (!documentEntry) return [];
  const xml = await documentEntry.async("string");
  const dimensions = [];
  const containers = xml.match(/<w:(?:drawing|pict)\b[\s\S]*?<\/w:(?:drawing|pict)>/g) || [];
  for (const container of containers) {
    const imageCount = (container.match(/<(?:a:blip|v:imagedata)\b/g) || []).length;
    if (!imageCount) continue;
    const extent = container.match(/<wp:extent\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
    const shapeStyle = container.match(/<v:shape\b[^>]*\bstyle="([^"]+)"/);
    let size = null;
    if (extent) {
      size = { width: Number(extent[1]) / 9525, height: Number(extent[2]) / 9525 };
    } else if (shapeStyle) {
      const width = shapeStyle[1].match(/(?:^|;)\s*width:\s*([\d.]+)(pt|px)/i);
      const height = shapeStyle[1].match(/(?:^|;)\s*height:\s*([\d.]+)(pt|px)/i);
      if (width && height) size = { width: cssSizeToPixels(width[1], width[2]), height: cssSizeToPixels(height[1], height[2]) };
    }
    for (let index = 0; index < imageCount; index += 1) dimensions.push(size);
  }
  return dimensions;
}

function titleFromFilename(filename) {
  return filename
    .replace(/\.(docx|pdf|md)$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferCategories(relativePath) {
  const matches = CATEGORY_RULES
    .filter(([, matcher]) => matcher.test(relativePath))
    .map(([category]) => category);
  return matches.length ? [...new Set(matches)] : ["General"];
}

function isResumeLike(relativePath) {
  const normalized = relativePath.toLowerCase();
  const filename = path.posix.basename(normalized);
  const generatedResume = /\/resume_gen\/(output|build)\//.test(normalized) && /\.(docx|pdf|md)$/.test(filename);
  const explicitlyNamed = /resume|curriculum|(^|[^a-z])cv([^a-z]|$)/.test(filename);
  return (explicitlyNamed || generatedResume)
    && !/analysis|assessment|report|guideline|statement|template|source|readme|framing/.test(filename);
}

async function walk(directory, output = []) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  await Promise.all(entries.map(async (entry) => {
    if (entry.name.startsWith("~$")) return;
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) await walk(absolutePath, output);
      return;
    }
    const extension = path.extname(entry.name).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) return;
    const stats = await fs.stat(absolutePath);
    const relativePath = path.relative(ARCHIVE_DIR, absolutePath).split(path.sep).join("/");
    output.push({
      id: encodeId(relativePath),
      name: entry.name,
      title: titleFromFilename(entry.name),
      path: relativePath,
      folders: relativePath.split("/").slice(0, -1),
      format: extension.slice(1),
      size: stats.size,
      modified: stats.mtime.toISOString(),
      categories: inferCategories(relativePath),
      resumeLike: isResumeLike(relativePath),
    });
  }));
  return output;
}

async function walkResearch(directory = RESEARCH_DIR, output = []) {
  if (!existsSync(directory)) return output;
  const entries = await fs.readdir(directory, { withFileTypes: true });
  await Promise.all(entries.map(async (entry) => {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkResearch(absolutePath, output);
    if (path.extname(entry.name).toLowerCase() !== ".md") return;
    const stats = await fs.stat(absolutePath);
    const relativePath = path.relative(RESEARCH_DIR, absolutePath).split(path.sep).join("/");
    output.push({
      id: encodeId(relativePath),
      name: entry.name,
      title: titleFromFilename(entry.name),
      path: relativePath,
      folders: relativePath.split("/").slice(0, -1),
      format: "md",
      size: stats.size,
      modified: stats.mtime.toISOString(),
    });
  }));
  return output;
}

app.get("/api/files", async (_request, response, next) => {
  try {
    const files = await walk(ARCHIVE_DIR);
    files.sort((a, b) => b.modified.localeCompare(a.modified) || a.path.localeCompare(b.path));
    response.set("Cache-Control", "no-store").json({
      files,
      scannedAt: new Date().toISOString(),
      archiveName: path.basename(ARCHIVE_DIR),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/research", async (_request, response, next) => {
  try {
    const files = await walkResearch();
    files.sort((a, b) => a.path.localeCompare(b.path));
    response.set("Cache-Control", "no-store").json({ files });
  } catch (error) {
    next(error);
  }
});

app.get("/api/research/document/:id", async (request, response, next) => {
  try {
    const { resolved } = safeResearchPath(request.params.id);
    const source = await fs.readFile(resolved, "utf8");
    response.json({ kind: "html", html: md.render(source), source: "markdown" });
  } catch (error) {
    next(error);
  }
});

app.get("/api/research/raw/:id", async (request, response, next) => {
  try {
    const { resolved } = safeResearchPath(request.params.id);
    response.sendFile(resolved);
  } catch (error) {
    next(error);
  }
});

app.get("/api/health", (_request, response) => {
  response.set("Cache-Control", "no-store").json({ app: APP_ID, archive: ARCHIVE_DIR });
});

app.get("/api/document/:id", async (request, response, next) => {
  try {
    const { relativePath, resolved } = safeArchivePath(request.params.id);
    const extension = path.extname(resolved).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) return response.status(415).json({ error: "Unsupported file type" });
    if (extension === ".pdf") {
      return response.json({ kind: "pdf", url: `/api/pdf-preview/${request.params.id}` });
    }
    if (extension === ".md") {
      const source = await fs.readFile(resolved, "utf8");
      return response.json({ kind: "html", html: md.render(source), source: "markdown" });
    }
    const imageDimensions = await extractDocxImageDimensions(resolved).catch(() => []);
    let imageIndex = 0;
    let sizedImages = 0;
    const result = await mammoth.convertToHtml(
      { path: resolved },
      { includeDefaultStyleMap: true, convertImage: mammoth.images.imgElement((image) => image.read("base64").then((data) => {
        const size = imageDimensions[imageIndex++];
        const attributes = { src: `data:${image.contentType};base64,${data}` };
        if (size?.width && size?.height) {
          const width = Math.max(1, Math.round(size.width));
          const height = Math.max(1, Math.round(size.height));
          attributes.width = String(width);
          attributes.height = String(height);
          attributes.style = `width:${width}px;max-width:100%;height:auto;object-fit:contain`;
          sizedImages += 1;
        }
        return attributes;
      })) },
    );
    response.json({
      kind: "html",
      html: result.value,
      source: "docx",
      notices: result.messages.map((message) => message.message),
      metrics: {
        images: imageIndex,
        sizedImages,
        imagesWithoutDimensions: Math.max(0, imageIndex - sizedImages),
        tables: (result.value.match(/<table\b/gi) || []).length,
      },
      relativePath,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/pdf-preview/:id", async (request, response, next) => {
  try {
    const { resolved } = safeArchivePath(request.params.id);
    if (path.extname(resolved).toLowerCase() !== ".pdf") return response.sendStatus(415);
    response
      .set("Cache-Control", "no-store")
      .set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(path.basename(resolved))}`);
    try {
      const preview = await createLinkedPdfPreview(resolved);
      return response
        .set("X-Resume-Atlas-Added-Links", String(preview.addedLinks))
        .set("X-Resume-Atlas-Link-Enhancement", preview.addedLinks ? "added" : "unchanged")
        .type("application/pdf")
        .send(preview.buffer);
    } catch (error) {
      console.warn(`PDF link enhancement skipped for ${path.basename(resolved)}: ${error.message}`);
      return response
        .set("X-Resume-Atlas-Added-Links", "0")
        .set("X-Resume-Atlas-Link-Enhancement", "fallback")
        .sendFile(resolved);
    }
  } catch (error) {
    next(error);
  }
});

app.get("/api/raw/:id", async (request, response, next) => {
  try {
    const { resolved } = safeArchivePath(request.params.id);
    const extension = path.extname(resolved).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) return response.sendStatus(415);
    response.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(path.basename(resolved))}`);
    response.sendFile(resolved);
  } catch (error) {
    next(error);
  }
});

app.use(express.static(path.join(APP_DIR, "public")));
app.get("/{*splat}", (_request, response) => response.sendFile(path.join(APP_DIR, "public", "index.html")));
app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(500).json({ error: error.message || "Unable to open this document" });
});

function portIsAvailable(port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once("error", (error) => error.code === "EADDRINUSE" ? resolve(false) : reject(error));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "127.0.0.1");
  });
}

async function findAvailablePort(startingPort, attempts = 20) {
  for (let offset = 0; offset <= attempts; offset += 1) {
    const port = startingPort + offset;
    if (await portIsAvailable(port)) return port;
    console.warn(`Port ${port} is already in use; trying ${port + 1}.`);
  }
  throw new Error(`No available local port found between ${startingPort} and ${startingPort + attempts}.`);
}

const port = await findAvailablePort(PREFERRED_PORT);
app.listen(port, "127.0.0.1", async () => {
  const url = `http://127.0.0.1:${port}`;
  try {
    const healthResponse = await fetch(`${url}/api/health`, { cache: "no-store" });
    const health = await healthResponse.json();
    if (!healthResponse.ok || health.app !== APP_ID || health.archive !== ARCHIVE_DIR) {
      throw new Error("The local server identity did not match Resume Atlas.");
    }
    console.log(`Resume archive browser verified: ${url}`);
    console.log(`Reading archive: ${ARCHIVE_DIR}`);
    if (process.env.OPEN_FIREFOX === "1") openNormalFirefox(`${url}/?source=vscode-resume-atlas`);
  } catch (error) {
    console.error(`Resume Atlas launch verification failed: ${error.message}`);
    process.exitCode = 1;
  }
});
