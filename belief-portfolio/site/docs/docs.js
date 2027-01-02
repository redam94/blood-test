// The documents work without this. It finds names in the reference and shows where the reader is.
const find = document.querySelector("#find");
if (find) {
  const input = find.querySelector("input");
  const index = document.querySelector("#index");
  const items = [...index.querySelectorAll("li")].map(li => [li, li.textContent.toLowerCase()]);
  const look = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const [li, text] of items) {
      li.hidden = !words.every(w => text.includes(w));
      n += !li.hidden;
    }
    for (const section of index.querySelectorAll("section")) section.hidden = !section.querySelector("li:not([hidden])");
    index.toggleAttribute("data-found", words.length > 0);
    find.querySelector("output").textContent = !words.length ? "" : n ? `${n} found` : "Nothing by that name. Try a shorter word.";
  };
  input.addEventListener("input", look);
  // Enter goes to the first one.
  find.addEventListener("submit", e => {
    e.preventDefault();
    if (input.value.trim()) index.querySelector("li:not([hidden]) a")?.click();
  });
  look();
}

const links = new Map([...document.querySelectorAll(".page nav li li a")].map(a => [a.hash.slice(1), a]));
const heads = [...document.querySelectorAll("article > h2")];
const mark = () => {
  const now = heads.findLast(h => h.getBoundingClientRect().top < 140);
  for (const [id, a] of links) {
    if (id === now?.id) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
};
addEventListener("scroll", mark, { passive: true });
mark();
// On a phone the list of documents scrolls sideways. Start it at this one.
const nav = document.querySelector(".page nav");
nav.scrollLeft = nav.querySelector("[aria-current=page]").offsetLeft - 12;
