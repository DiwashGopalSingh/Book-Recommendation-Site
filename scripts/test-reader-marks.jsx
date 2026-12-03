import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { AnnotatedChapter } from "../src/components/library/AnnotatedChapter";

let items = [];
window.fetch = async (_, options = {}) => {
  if (options.method === "POST") items.push({ ...JSON.parse(options.body), id: String(items.length + 1) });
  return { ok: true, json: async () => ({ items: [...items] }) };
};

function Reader() {
  const [chapter, setChapter] = useState(0);
  return <>
    <button onClick={() => setChapter(1)}>Next chapter</button>
    <AnnotatedChapter slug="test" chapter={chapter} changeChapter={setChapter} fontClass=""
      paragraphs={["Opening of chapter " + chapter, "Another passage to save"]} />
  </>;
}

const pause = () => new Promise(resolve => setTimeout(resolve, 60));
function click(label) {
  const button = [...document.querySelectorAll("button")].find(el => el.textContent.startsWith(label));
  if (!button) throw new Error("Missing control: " + label);
  button.click();
}

async function checkReader() {
  createRoot(document.getElementById("root")).render(<Reader />);
  await pause();
  document.querySelector('[aria-label="Bookmark paragraph 1"]').click();
  await pause();
  const paragraph = document.querySelector('[data-paragraph="1"]');
  const range = document.createRange();
  range.setStart(paragraph.firstChild, 8);
  range.setEnd(paragraph.firstChild, 15);
  window.getSelection().addRange(range);
  paragraph.dispatchEvent(new Event("pointerup", { bubbles: true }));
  await pause();
  click("Save highlight");
  await pause();
  if (items.length !== 2 || document.querySelector("mark")?.textContent !== "passage") throw new Error("Selection was not saved");
  click("Next chapter");
  await pause();
  click("Saved passages");
  await pause();
  click("Highlight");
  await pause();
  if (document.activeElement.dataset.paragraph !== "1" || document.querySelector("mark")?.textContent !== "passage") {
    throw new Error("Jump to highlighted passage failed");
  }
  document.title = "Reader test passed";
}
checkReader().catch(error => { document.title = error.message; });
