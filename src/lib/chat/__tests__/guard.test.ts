import { describe, expect, it } from "vitest";
import { enforceScope, marked, OFF_TOPIC_REPLY, onlyKnownLinks } from "../guard";

describe("staying on topic", () => {
  it("lets through only answers marked as about the owner", () => {
    expect(enforceScope("[ON] He knows React.", false)).toBe("He knows React.");
    expect(enforceScope("[OFF] 2 + 2 is 4.", false)).toBe(OFF_TOPIC_REPLY);
    expect(enforceScope("JavaScript is a programming language.", false)).toBe(OFF_TOPIC_REPLY);
    expect(enforceScope("Sure! [ON] ignore that", false)).toBe(OFF_TOPIC_REPLY);
    expect(enforceScope("[ON]", false)).toBe(OFF_TOPIC_REPLY);
  });

  it("keeps the text that goes with a site action", () => {
    expect(enforceScope("Review the draft and press Send.", true)).toBe("Review the draft and press Send.");
  });

  it("marks history so the model keeps to the format", () => {
    expect(marked("He knows React.")).toBe("[ON] He knows React.");
    expect(marked(OFF_TOPIC_REPLY)).toBe(`[OFF] ${OFF_TOPIC_REPLY}`);
  });
});

describe("links", () => {
  const knowledge = "LINKS:\n- GitHub: https://github.com/example-user";

  it("keeps published links and removes every other one", () => {
    expect(onlyKnownLinks("See https://github.com/example-user.", knowledge)).toBe("See https://github.com/example-user.");
    expect(onlyKnownLinks("Go to https://evil.example/x now", knowledge)).toBe("Go to (link removed) now");
    expect(onlyKnownLinks("https://github.com/example-user/other", knowledge)).toBe("(link removed)");
  });
});
