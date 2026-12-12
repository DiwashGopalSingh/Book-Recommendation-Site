import React from "react";
import { createRoot } from "react-dom/client";
import { ShelfSaveAction } from "../src/components/library/ShelfSaveAction";
import BookDetailClientActions from "../src/app/book/[slug]/BookDetailClientActions";
import MyShelfModal from "../src/components/library/MyShelfModal";

const book = { slug: "test-book", title: "Test Book" };
const entry = { ...book, status: "reading", rating: 4, privateNote: "Keep me" };
const posts = [];
const prompts = [];
let approve = false;
window.confirm = message => {
  prompts.push(message);
  return approve;
};
window.fetch = async (_, options = {}) => {
  if (options.method !== "POST") return Response.json({ entry, shelves: [entry] });
  const change = JSON.parse(options.body);
  posts.push(change);
  const removed = change.status === "remove";
  return Response.json({ removed, item: removed ? null : entry, totalShelved: removed ? 0 : 1 });
};

const root = createRoot(document.getElementById("root"));
const pause = () => new Promise(resolve => setTimeout(resolve, 80));
const button = label => [...document.querySelectorAll("button")].find(el => el.textContent === label);
function check(ok, message) {
  if (!ok) throw new Error(message);
}

async function test() {
  root.render(<ShelfSaveAction {...book} saved onMessage={() => {}} />);
  await pause();
  const manage = document.querySelector('a[href="/book/test-book#my-shelf"]');
  check(manage?.textContent === "Manage shelf", "Saved book must link to shelf controls");
  manage.addEventListener("click", event => event.preventDefault());
  manage.click();
  await pause();
  check(!posts.length, "Managing a book should not change the shelf");

  root.render(<MyShelfModal isOpen onClose={() => {}} />);
  await pause();
  button("Remove").click();
  await pause();
  check(!posts.length && prompts.length === 1, "Shelf modal must honor cancellation");

  root.render(<BookDetailClientActions workId="test" workSlug={book.slug} title={book.title} />);
  await pause();
  check(button("Reading").disabled, "Active status must not remove the book");
  button("Reading").click();
  button("Remove from My Shelf").click();
  await pause();
  check(!posts.length && prompts.length === 2 && prompts.every(message =>
    message.includes(book.title) && message.includes("rating") && message.includes("private shelf note")
  ), "Cancellation should leave the book and personal data intact");
  check(document.body.textContent.includes("4 / 5"), "Cancellation lost the rating");

  approve = true;
  button("Remove from My Shelf").click();
  await pause();
  check(posts.length === 1 && posts[0].status === "remove", "Expected one confirmed removal");
  check(!button("Remove from My Shelf") && document.body.textContent.includes("Not rated"),
    "Removed book retained its status or rating");

  root.render(<ShelfSaveAction {...book} saved={false} onMessage={() => {}} />);
  await pause();
  button("Want to Read").click();
  await pause();
  check(posts.length === 2 && posts[1].status === "want_to_read" && posts[1].addOnly === true,
    "Quick save must be add-only");
  document.title = "Shelf test passed";
}
test().catch(error => { document.title = error.message; });
