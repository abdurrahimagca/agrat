const isInside = (address: string | null) => !address || /^(blob|data):|^#/i.test(address.trim());

/**
 * Takes out what makes a browser connect to another server. The security policy stops such pages
 * from loading, but Chromium connects before it asks, which already tells that a book was opened.
 * Elements stay where they are, because places in a book are counted by them.
 */
export function clean(text: string, type: DOMParserSupportedType) {
  const page = new DOMParser().parseFromString(text, type);
  for (const element of page.querySelectorAll("*")) {
    const drop = (...names: string[]) => names.forEach((name) => element.removeAttribute(name));
    switch (element.localName.toLowerCase()) {
      case "meta":
        if (element.getAttribute("http-equiv")?.trim().toLowerCase() === "refresh")
          drop("http-equiv", "content");
        break;
      case "iframe":
      case "frame":
        drop("src", "srcdoc");
        break;
      case "object":
        drop("data");
        break;
      case "embed":
        drop("src");
        break;
      case "form":
        drop("action");
        break;
      case "link":
        if (!isInside(element.getAttribute("href"))) drop("href");
        break;
      case "a":
      case "area":
        drop("ping");
    }
    drop("formaction");
  }
  return type === "text/html"
    ? "<!doctype html>" + page.documentElement.outerHTML
    : new XMLSerializer().serializeToString(page);
}

export const isPage = (type: string): type is DOMParserSupportedType =>
  ["application/xhtml+xml", "text/html", "image/svg+xml"].includes(type);

const links = "a, area";
const addressOf = (link?: Element) =>
  link?.getAttribute("href") ?? link?.getAttributeNS("http://www.w3.org/1999/xlink", "href");

/**
 * Links that foliate-js doesn't follow itself, and so would replace the chapter: in pictures and
 * image maps. It also changes their addresses, so `original` has the chapter as it was.
 */
export function followLinks(
  page: Document,
  original: () => Promise<Document>,
  follow: (address: string) => void,
) {
  page.addEventListener("click", async (event) => {
    const link = (event.target as Element).closest(links);
    if (!link || link.matches("a[href]") || !addressOf(link)) return;
    event.preventDefault();
    const index = [...page.querySelectorAll(links)].indexOf(link);
    const address = addressOf((await original()).querySelectorAll(links)[index]);
    if (address) follow(address);
  });
  page.addEventListener("submit", (event) => event.preventDefault());
}
