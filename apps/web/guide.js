// /guide: CSS (:target) shows one role; this only tells screen readers which role link is current. No JS: all roles show.
const links = [...document.querySelectorAll(".role-nav a")];
const mark = () => {
  const on = links.find((a) => a.hash === location.hash) ?? links[0]; // no or other hash: "All roles"
  for (const a of links) a === on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
};
mark();
addEventListener("hashchange", mark);
