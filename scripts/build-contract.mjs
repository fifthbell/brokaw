import { cp, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourceSchemas = join(root, "src", "schemas");
const distributionSchemas = join(root, "dist", "schemas");

await mkdir(distributionSchemas, { recursive: true });
await cp(sourceSchemas, distributionSchemas, { recursive: true });

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const importBuilt = async (path) =>
  import(pathToFileURL(join(root, path)).href);

const manifestSchema = await readJson(
  join(sourceSchemas, "cronkite-manifest.schema.json"),
);
const packageJson = await readJson(join(root, "package.json"));
const { cronkiteManifest } = await importBuilt("dist/cronkite-manifest.js");
const renderer = await importBuilt("dist/renderer.js");
const { layoutFiles } = await importBuilt("dist/layouts.js");
const { outletConfig } = await importBuilt("dist/outlet-config.js");
const { version } = await importBuilt("dist/version.js");
const { assertManifestAlignment } = await importBuilt(
  "dist/manifest-validation.js",
);
const { addContractFormats } = await importBuilt("dist/json-schema-formats.js");

const ajv = new Ajv2020({ allErrors: true, strict: false });
addContractFormats(ajv);
const validateManifest = ajv.compile(manifestSchema);

if (!validateManifest(cronkiteManifest)) {
  throw new Error(
    `Cronkite manifest schema validation failed: ${ajv.errorsText(
      validateManifest.errors,
      { separator: "; " },
    )}`,
  );
}

assertManifestAlignment(cronkiteManifest, {
  layouts: Object.keys(layoutFiles),
  languages: outletConfig.supportedLanguages,
  defaultLanguage: outletConfig.defaultLanguage,
  packageName: packageJson.name,
  packageVersion: packageJson.version,
  exportedVersion: version,
});

const requireExport = (name, owner) => {
  if (typeof renderer[name] !== "function") {
    throw new Error(`${owner} declares missing function export ${name}`);
  }
};

const assertPackedFile = async (path, owner) => {
  const resolved = join(root, path);
  if (!resolved.startsWith(`${join(root, "dist")}/`)) {
    throw new Error(`${owner} path escapes the packed dist directory: ${path}`);
  }
  if (!(await stat(resolved)).isFile()) {
    throw new Error(`${owner} path is not a regular packed file: ${path}`);
  }
};

for (const [name, descriptor] of Object.entries(
  cronkiteManifest.renderables ?? {},
)) {
  if ("export" in descriptor) requireExport(descriptor.export, name);
  if ("entry" in descriptor) await assertPackedFile(descriptor.entry, name);
  if ("inputSchema" in descriptor) {
    await assertPackedFile(descriptor.inputSchema, name);
  }
  for (const [resourceName, resource] of Object.entries(
    descriptor.resources ?? {},
  )) {
    await assertPackedFile(resource.schema, `${name}.${resourceName}`);
  }
}

for (const [name, capability] of Object.entries(
  cronkiteManifest.capabilities ?? {},
)) {
  requireExport(capability.export, `capability ${name}`);
}

for (const schemaName of [
  "canonical-document.schema.json",
  "feed-renderable-input.schema.json",
  "live-program-release-input.schema.json",
  "redirect-input.schema.json",
  "robots-input.schema.json",
  "sitemap-index-input.schema.json",
  "sitemap-input.schema.json",
  "feed-input.schema.json",
]) {
  const schema = await readJson(join(sourceSchemas, schemaName));
  ajv.compile(schema);
}

// The live-program release ships as static assets (fifthbell/cronkite#175): Cronkite writes them when it
// loads this version, the immutable files first and html/program.html, the pointer, last.
const LIVE_PROGRAM = { programId: "fifthbell", apiBaseUrl: "https://api.alcantara.gaulatti.com" };
const IMMUTABLE = "public, max-age=31536000, immutable";
const POINTER_KEY = "html/program.html";
const releaseFiles = renderer.liveProgramReleaseFiles(LIVE_PROGRAM);
if (releaseFiles.at(-1)?.key !== POINTER_KEY) {
  throw new Error("the live-program pointer must be the last release file");
}
const releaseAssets = {};
for (const file of releaseFiles) {
  // A file the page bundle already packs is referenced there; one the release generates is written beside it.
  const packed = `dist/live-program-page/${file.key.replace(`html/program-releases/${version}/`, "")}`;
  const same = await readFile(join(root, packed)).then(
    (body) => body.equals(file.body),
    () => false,
  );
  const source = same ? packed : `dist/live-program-release/${file.key}`;
  if (!same) {
    await mkdir(dirname(join(root, source)), { recursive: true });
    await writeFile(join(root, source), file.body);
  }
  await assertPackedFile(source, file.key);
  releaseAssets[file.key] = {
    source,
    contentType: file.contentType,
    cacheControl: file.key === POINTER_KEY ? "no-store, max-age=0, must-revalidate" : IMMUTABLE,
  };
}
const emittedManifest = {
  ...cronkiteManifest,
  templateRendering: {
    ...cronkiteManifest.templateRendering,
    staticAssets: { ...cronkiteManifest.templateRendering.staticAssets, ...releaseAssets },
  },
};
if (!validateManifest(emittedManifest)) {
  throw new Error(
    `Cronkite manifest with the live-program release is invalid: ${ajv.errorsText(validateManifest.errors, { separator: "; " })}`,
  );
}

await writeFile(
  join(root, "dist", "cronkite-manifest.json"),
  `${JSON.stringify(emittedManifest, null, 2)}\n`,
);

console.log(
  `Validated and emitted ${cronkiteManifest.package}@${cronkiteManifest.version} Cronkite manifest.`,
);
