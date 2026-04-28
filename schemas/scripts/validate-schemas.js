#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { Ajv } = require("ajv");
const addFormats = require("ajv-formats");

const SCHEMAS_DIR = path.resolve(__dirname, "..");
const EVENTS_DIR = path.join(SCHEMAS_DIR, "events");
const EXAMPLES_DIR = path.join(SCHEMAS_DIR, "examples");

const EVENT_TYPES = [
  "cleanup_logged",
  "iot_signal",
  "lab_result",
  "pmds_dataset_ingested",
  "intervention_created",
  "intervention_updated",
];

function loadJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`Invalid JSON: ${filePath} - ${e.message}`);
  }
}

function validateSchemaSyntax(ajv, schemaObj, filePath) {
  try {
    ajv.compile(schemaObj);
  } catch (e) {
    throw new Error(`Invalid JSON Schema: ${filePath} - ${e.message}`);
  }
}

function main() {
  const runTests = process.argv.includes("--test");
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);

  let failed = false;

  // 1. Validate common.json if present
  const commonPath = path.join(SCHEMAS_DIR, "common.json");
  if (fs.existsSync(commonPath)) {
    try {
      const common = loadJson(commonPath);
      validateSchemaSyntax(ajv, common, commonPath);
      console.log("OK common.json");
    } catch (e) {
      console.error(e.message);
      failed = true;
    }
  }

  // 2. Validate envelope.json (keep schema for --test)
  const envelopePath = path.join(SCHEMAS_DIR, "envelope.json");
  let envelopeSchema;
  try {
    envelopeSchema = loadJson(envelopePath);
    validateSchemaSyntax(ajv, envelopeSchema, envelopePath);
    console.log("OK envelope.json");
  } catch (e) {
    console.error(e.message);
    failed = true;
  }

  // 3. Validate all event schemas
  const eventSchemas = {};
  for (const eventType of EVENT_TYPES) {
    const versionDir = path.join(EVENTS_DIR, eventType);
    const v1Path = path.join(versionDir, "v1.json");
    if (!fs.existsSync(v1Path)) {
      console.error(`Missing: ${v1Path}`);
      failed = true;
      continue;
    }
    try {
      const schema = loadJson(v1Path);
      validateSchemaSyntax(ajv, schema, v1Path);
      eventSchemas[eventType] = { "1": schema };
      console.log(`OK events/${eventType}/v1.json`);
    } catch (e) {
      console.error(e.message);
      failed = true;
    }
  }

  // 4. If --test: validate examples
  if (runTests && envelopeSchema) {
    const validateEnvelope = ajv.compile(envelopeSchema);

    const envelopeExamplePath = path.join(EXAMPLES_DIR, "envelope-valid.json");
    if (fs.existsSync(envelopeExamplePath)) {
      const doc = loadJson(envelopeExamplePath);
      if (!validateEnvelope(doc)) {
        console.error("envelope-valid.json failed:", JSON.stringify(validateEnvelope.errors, null, 2));
        failed = true;
      } else {
        console.log("OK example envelope-valid.json");
      }
    }

    for (const eventType of EVENT_TYPES) {
      const examplePath = path.join(EXAMPLES_DIR, `${eventType}-v1.json`);
      if (!fs.existsSync(examplePath)) {
        console.error(`Missing example: ${examplePath}`);
        failed = true;
        continue;
      }
      const schema = eventSchemas[eventType]?.["1"];
      if (!schema) continue;
      const validatePayload = ajv.compile(schema);
      const payload = loadJson(examplePath);
      if (!validatePayload(payload)) {
        console.error(`${eventType}-v1.json failed:`, JSON.stringify(validatePayload.errors, null, 2));
        failed = true;
      } else {
        console.log(`OK example ${eventType}-v1.json`);
      }
    }
  }

  if (failed) {
    process.exit(1);
  }
  console.log("All validations passed.");
}

main();
