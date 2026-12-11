// Throw-away content for browser tests. Written straight to a TEST database, never the dev database.
import { MongoClient } from "mongodb";

const now = new Date();
const priv = { adminNotes: "E2E_PRIVATE_SENTINEL", createdAt: now, updatedAt: now };
const pub = { status: "published", publishedAt: now };
const draft = { status: "draft", publishedAt: null };

export async function seedFixtures(uri, dbName) {
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);
  await db.dropDatabase();
  await db.collection("profile").insertOne({
    _id: "profile", name: "Tushar", headline: "Full-stack engineer", identity: "I build fast, accessible, interesting things.",
    bio: "This is a fixture biography used by the automated browser tests.", location: "Earth",
    socialLinks: [{ label: "Example site", url: "https://example.com" }], ...pub, ...priv,
  });
  await db.collection("settings").insertOne({
    _id: "settings", defaultTheme: "dark",
    scene: {
      nodes: [
        { id: "about", label: "About", position: [-6, 2, 0], color: "#8b8bff", enabled: true },
        { id: "work", label: "Selected Work", position: [-3, -4, 2], enabled: true },
        { id: "skills", label: "Skills", position: [4, -3, -1], enabled: true },
        { id: "experience", label: "Experience", position: [6, 2, 1], enabled: true },
        { id: "ai-lab", label: "AI Lab", position: [2, 5, -2], enabled: true },
        { id: "contact", label: "Contact", position: [0, -6, -3], enabled: true },
      ],
      cameraDistance: 12, cameraFov: 55, starCount: 800,
    },
    seo: { siteTitle: "Tushar (E2E)", description: "Fixture site for browser tests." },
    chat: { enabled: true, maxInputChars: 500, maxOutputTokens: 600, historyLimit: 8, perIpPerHour: 20, dailyRequestBudget: 500, dailyTokenBudget: 1000 },
    updatedAt: now,
  });
  const project = (slug, title, extra = {}) => ({
    slug, title, summary: `Summary for ${title}.`, problem: "The problem statement.", solution: "The solution.", myContribution: "What I did.",
    technologies: ["TypeScript", "React"], features: ["Fast", "Accessible"], architectureOverview: "", screenshots: [], featured: false, order: 1, seo: {}, ...priv, ...extra,
  });
  await db.collection("projects").insertMany([
    project("fixture-one", "Fixture Project One", pub), project("fixture-two", "Fixture Project Two", { ...pub, order: 2 }),
    project("fixture-draft", "E2E_DRAFT_SENTINEL project", draft),
  ]);
  await db.collection("skills").insertMany([
    { name: "TypeScript", category: "Languages", level: 5, order: 1, ...pub, ...priv },
    { name: "React", category: "Frontend", level: 4, order: 2, ...pub, ...priv },
  ]);
  await db.collection("experience").insertOne({ role: "Engineer", organization: "Fixture Co", startDate: "2021-03", current: true, summary: "Built things.", highlights: ["Shipped a thing"], order: 1, ...pub, ...priv });
  await db.collection("aiExperiments").insertOne({ slug: "fixture-agent", title: "Fixture Agent", summary: "An AI experiment.", description: "Details.", technologies: ["Gemini"], media: [], featured: false, order: 1, seo: {}, ...pub, ...priv });
  await client.close();
}

export async function dropDb(uri, dbName) {
  const client = new MongoClient(uri);
  await client.connect();
  await client.db(dbName).dropDatabase();
  await client.close();
}
