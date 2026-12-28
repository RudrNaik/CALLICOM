import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { Marked } from "marked";

/**
 * These sections are specifically omitted due to them being empty or google's export converts them poorly.
 * It is a rulebook 'reference' not the entire thing.
 * NOTE: it will only omit the section, not the subsections below or inside of it.
 */
const omittedSections = [
  " ",
  "![][image1]",
  "Character Creation",
  "Rotor Wing Vehicles",
  "Ground Vehicles",
  "Movement Rules",
  "Injuries",
  "Glossary"
];

const marked = new Marked({ gfm: true });

const here = path.dirname(fileURLToPath(import.meta.url));
const rulebookPath = path.resolve(
  here,
  "../../../documents/CALAMARI TTRPG HANDBOOK.md",
);

const raw = fs.readFileSync(rulebookPath, "utf-8");
const { content } = matter(raw);

// Specifically replaces ﻿ due to it creating rectangles in the UI. No good.
const lines = content.replace(/\v/g, "<br>").replace(/[`\uFEFF]/g, "").split("\n");

/**
 * Checks if a string would be a markdown header, denoted by the line starting with some amount of `#` without any leading spaces.
 * @param {*} str input string.
 * @returns 2 value array containing if it's a header line and what depth it would be. [bool, num]
 */
function startsWithPound(line) {
  try {
    if (!line.includes("#")) {
      return [false, 0];
    }

    let poundStart = false;
    let depth = 0;

    for (let i = 0; i < 3; i++) {
      if (line[i] == "#") {
        depth++;
        poundStart = true;
      } else {
        break;
      }
    }

    return [poundStart, depth];
  } catch (error) {
    console.log(line);
  }
}

/**
 * Constructor for JSON sections.
 * @param {*} title the title of the section, denoted by the header line.
 * @param {*} depth the depth of the section, determined by the amount of '#' in the header line
 * @param {*} body the body text.
 * @returns a JSON oject with the title, depth, and body attributes assigned.
 */
function createJSONSection(title, depth, body, parent) {
  return {
    title: title,
    depth: depth,
    body: body,
  };
}

/**
 * checks if a line needs to be skipped, trims, then strips the line of '`','#', and '*' before checking if it's included in the skippables array.
 * @param {*} line the specific line
 * @param {*} skippables an array of skippable sections.
 * @returns
 */
function checkSkippableSections(line, skippables) {
  if (skippables.includes(line.replace(/[#*`]/g, "").trim())) {
    return true;
  } else {
    return false;
  }
}

/**
 * Recursively goes through the rulebook's .md export from google to create new JSON data and push it to an array for json stringification and export.
 * @param {*} content the full content to parse
 * @param {*} startLineIndex the starting line index, used for recursion to pick up where we left off
 * @param {*} sections the array of individual JSON objects.
 * @returns
 */
function buildJSONSectionRecursive(content, startLineIndex, sections) {
  let body = "";
  let title = content[startLineIndex];
  let depth = startsWithPound(content[startLineIndex])[1];
  let j = startLineIndex + 1;

  while (j < content.length && !startsWithPound(content[j])[0]) {
    if (startsWithPound(content[j])[0]) {
      buildJSONSectionRecursive(lines, j, sections, title);
    } else {
      if (content[j] === "" && j != startLineIndex + 1) {
        body += "\n\n";
      } else {
        body += content[j] + "\n";
      }
      //console.log(content[j]);
    }
    j++;
  }

  let jsonSection = createJSONSection(title, depth, body);

  if (!checkSkippableSections(title, omittedSections)) {
    sections.push(jsonSection);
  }

  return [jsonSection, j];
}

/**
 * Renders a section's output from MD to HTML to ensure we dont have to try and use react-markdown for optimization.
 * We use dangerouslySetInnerHTML in the react components, but the JSON data is internal and we know what it'll always be.
 * Need to find a better solution but I also dont have all the time in the world.
 * @param {*} section a section from buildJSONSectionRecursive.
 * @param {*} index the section's position, used for its id.
 * @returns the section as it is written to rulebook.json.
 */
function jsonToHTML(section, index) {
  return {
    id: `rule-${index}`,
    depth: section.depth,
    titleHtml: marked.parseInline(section.title.replace(/^#+\s*/, "")),
    bodyHtml: marked.parse(section.body),
    searchText: `${section.title} ${section.body}`.toLowerCase(),
  };
}

/**
 * Exports data to a .json file in the data directory.
 * @param {*} data the specific data being exported into a.json file.
 * @param {*} name the name of the file.
 */
function exportToFile(data, name) {
  const filePath = path.join(here, "../data", name);

  try {
    const jsonData = JSON.stringify(data, null, 2);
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
  let endString = "## ";
  let startString = "# **Glossary**";
  let counter = findSectionIndexNaive(content, startString);
  let sections = [];
  for (let i = counter; i < content.length; i++) {
    //console.log(content[i] === startString);

    if (startsWithPound(content[i])[0] && content[i] != endString) {
      let jsonSections = buildJSONSectionRecursive(content, i, sections);

      i = jsonSections[1] - 1;
    } else {
      break;
    }
  }

  console.log(findSectionIndexNaive(content, startString, counter))

  exportToFile(sections.map(jsonToHTML), "glossary.json");
}

main(lines);

//console.log(lines[96] === "");
// console.log(lines[95])
// console.log(startsWithPound(lines[95]))
