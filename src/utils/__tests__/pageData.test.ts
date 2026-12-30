import { describe, expect, it } from "vitest";
import { pageForDataFile } from "@/lib/pageData";

const pages = new Set(["/", "/home", "/login", "/drives/edit", "/ohio/bmv-5791"]);
const go = (path: string) => pageForDataFile(new URL(path, "https://drivetron.app"), pages);

describe("pageForDataFile", () => {
  it("sends a page's data file to the page", () => {
    expect(go("/home.txt")).toBe("/home");
    expect(go("/ohio/bmv-5791.txt")).toBe("/ohio/bmv-5791");
    expect(go("/index.txt")).toBe("/");
  });

  it("keeps the query, without the router's own parameter", () => {
    expect(go("/login.txt?next=%2Fsetup%3Fstate%3Dohio&_rsc=abc")).toBe("/login?next=%2Fsetup%3Fstate%3Dohio");
    expect(go("/drives/edit.txt?id=x1")).toBe("/drives/edit?id=x1");
    expect(go("/home.txt?_rsc=abc")).toBe("/home");
  });

  it("leaves everything else alone", () => {
    for (const path of ["/home", "/robots.txt", "/llms.txt", "/login/__next.login.__PAGE__.txt", "/nope.txt"]) expect(go(path)).toBeNull();
  });
});
