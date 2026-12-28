import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

/** 
 * NOTE: DONT USE THIS RIGHT NOW AS IT WILL MESS WITH ESTABLISHED CHARACTERS AND THEIR GEARSETS AS IT WILL CHANGE THE IDS
 * 
 * BIG NO NO, DONT RUN THIS UNTIL WE CAN SORT OUT HOW TO NOT CHANGE ALL THE IDs.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const rulebookPath = path.resolve(
  here,
  "../../../documents/CALAMARI TTRPG HANDBOOK.md",
);

const raw = fs.readFileSync(rulebookPath, "utf-8");
const { content } = matter(raw);

// Specifically replaces ﻿ due to it creating rectangles in the UI. No good.
const lines = content.replace(/\v/g, "<br>").replace(/[`\uFEFF]/g, "").split("\n");

/** Slot names used in the handbook which differ from the ones the app expects. */
const slotAliases = { Helmet: "Headgear", Gear: "Equipment" };

/**
 * Removes markdown formatting from a line.
 * @param {*} line the specific line
 * @returns the plain text.
 */
function stripMarkdown(line) {
  return line
    .replace(/<br>/g, " ")
    .replace(/^\s*#+/, "")
    .replace(/(?<!\\)\*/g, "")
    .replace(/\\(?=[^A-Za-z0-9\s])/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Converts a string into a camelCase, used for turning titles into ids, ex: "Fast-Load Gloves" becomes "fastLoadGloves".
 * @param {string} str string to convert to camelCase
 * @returns {string} new string that is in camelCase.
 */
function toCamelCase(str) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’"“”.]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word, i) =>
      i === 0 ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join("");
}

const pieceHeader =
  /^(.*?)\s*\[(Equipment|Headgear|Helmet|Gear|Vest|Gloves|Patch)\](?:\s*\[Tier (\d)\])?:?$/;

/**
 * Goes through the gearset portion of the handbook and groups it into classes, gearsets and pieces.
 * @param {string[]} content the full content to parse
 * @param {number} start index of the first class header.
 * @param {number} end index of the line to stop at.
 * @returns an array of Objects nested in one another to match the existing geasrSets.json schema.
 */
function buildGearsets(content, start, end) {
  const classes = [];
  let gearset = null;
  let piece = null;
  let field = "flavor";

  for (let i = start; i < end; i++) {
    const text = stripMarkdown(content[i]);
    if (!text) continue;

    const header = text.match(pieceHeader);
    const isTopHeader = /^#\s/.test(content[i]);

    if (header && gearset) {
      const slot = slotAliases[header[2]] ?? header[2];
      piece = {
        id: `${gearset.id}_${toCamelCase(header[1])}`,
        name: header[1].replace(/[“”]/g, ""),
        slot: slot,
        tier: Number(header[3] ?? 0),
        flavor: "",
        effect: "",
      };
      gearset.pieces.push(piece);
      field = "flavor";
    } else if (isTopHeader && /^#\s+\*\*/.test(content[i])) {
      const [, name, maker = ""] = text.match(/^(.*?)(?:\s*\((.*)\))?$/);
      gearset = {
        id: toCamelCase(name),
        name: name,
        manufacturer: maker.replace(/:\s*/, "_").replace(/ Dynamics/, "_Dynamics"),
        pieces: [],
      };
      classes[classes.length - 1].gearsets.push(gearset);
      piece = null;
    } else if (isTopHeader) {
      const id = text.startsWith("Universal") ? "universal" : toCamelCase(text);
      classes.push({ class: id, gearsets: [] });
      gearset = null;
      piece = null;
    } else if (piece) {
      let value = text;
      if (/^Effect\s*:/.test(value)) {
        field = "effect";
        value = value.replace(/^Effect\s*:\s*/, "");
      } else if (field === "flavor") {
        value = value.replace(/^[“”\s]+|[“”\s]+$/g, "");
      }
      if (value) piece[field] += (piece[field] ? "\n" : "") + value;
    }
  }

  return classes;
}

/**
 * Exports data to a .json file in the data directory.
 * @param {*} data the specific data being exported into a.json file.
 * @param {*} name the name of the file.
 */
function exportToFile(data, name) {
  const filePath = path.join(here, "../data", name);

  try {
    const jsonData = JSON.stringify(data, null, 4);
    fs.writeFileSync(filePath, jsonData, "utf-8");
    console.log("File successfully saved");
  } catch (e) {
    console.error("Cant write file", e);
  }
}

/** 
 * Finds the index of a specific section. Dubbed 'Naive' because its literally an O(n) loop over the entire markdown file. There's probably a better way to implement this. 
 * However for our use case, the time complexity does not matter as we're only ever running this to update a file before pushing it to main. This never gets run by end-users.
 * @param content the entire .md file converted into an array of its lines. 
 * @param startString the EXACT string of the section header. For example, a string of "# **Glossary**" will work while "# **glossary**" wont due to capitalization.
 */
function findSectionIndexNaive(content, startString) { 
  for(let i = 0; i < content.length; i++){
    if(content[i].includes(startString)){
      return i;
    } 
  }

  return null;
}

export function main(content) {
  let startString = "# Rifleman";
  let endString = "# **Glossary**";
  let start = findSectionIndexNaive(content, startString);
  let end = findSectionIndexNaive(content, endString);
  let classes = buildGearsets(content, start, end);

  exportToFile(classes, "geasrSets.json");
}

main(lines);
