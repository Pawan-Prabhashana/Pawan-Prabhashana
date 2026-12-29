// Reads public GitHub data via the GraphQL API using GITHUB_TOKEN and writes
// profile/data/github.json (and the avatar). With no token it exits cleanly.

import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, "config.json"), "utf8"));
const dataDir = join(here, "data");

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log("No GITHUB_TOKEN set. Skipping live fetch; render will use sample data.");
  process.exit(0);
}

const login = cfg.username;

const query = `
query($login:String!){
  user(login:$login){
    login name avatarUrl
    followers{ totalCount }
    pullRequests{ totalCount }
    issues{ totalCount }
    repositories(first:100, ownerAffiliations:OWNER, isFork:false, orderBy:{field:STARGAZERS,direction:DESC}){
      totalCount
      nodes{
        stargazerCount
        languages(first:10, orderBy:{field:SIZE,direction:DESC}){
          edges{ size node{ name color } }
        }
      }
    }
    contributionsCollection{
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar{
        totalContributions
        weeks{ contributionDays{ date contributionCount contributionLevel } }
      }
    }
  }
}`;

async function run() {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `${login}-profile-cards`,
    },
    body: JSON.stringify({ query, variables: { login } }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error("GraphQL: " + JSON.stringify(json.errors));
  const u = json.data.user;
  if (!u) throw new Error(`User not found: ${login}`);

  // calendar, with GitHub's own per-day contribution level (0..4)
  const LVL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const calendar = [];
  for (const w of u.contributionsCollection.contributionCalendar.weeks)
    for (const d of w.contributionDays)
      calendar.push({ date: d.date, count: d.contributionCount, level: LVL[d.contributionLevel] ?? 0 });

  // languages aggregated across repos
  const langMap = new Map();
  let stars = 0;
  for (const repo of u.repositories.nodes) {
    stars += repo.stargazerCount;
    for (const e of repo.languages.edges) {
      const cur = langMap.get(e.node.name) || { size: 0, color: e.node.color };
      cur.size += e.size;
      langMap.set(e.node.name, cur);
    }
  }
  const entries = [...langMap.entries()].sort((a, b) => b[1].size - a[1].size);
  const total = entries.reduce((a, [, v]) => a + v.size, 0) || 1;
  const top = entries.slice(0, 5);
  const otherSize = entries.slice(5).reduce((a, [, v]) => a + v.size, 0);
  const languages = top.map(([name, v]) => ({ name, size: v.size, color: v.color || cfg.colors.accent, pct: (v.size / total) * 100 }));
  if (otherSize > 0) languages.push({ name: "Other", size: otherSize, color: cfg.colors.dark.squares[2], pct: (otherSize / total) * 100 });

  const out = {
    fetchedAt: new Date().toISOString(),
    login: u.login,
    name: u.name,
    totals: {
      commits: u.contributionsCollection.totalCommitContributions,
      prs: u.pullRequests.totalCount,
      issues: u.issues.totalCount,
      stars,
      repos: u.repositories.totalCount,
      followers: u.followers.totalCount,
      contributions: u.contributionsCollection.contributionCalendar.totalContributions,
    },
    languages,
    calendar,
  };

  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, "github.json"), JSON.stringify(out, null, 2));
  console.log(`Saved profile/data/github.json (${calendar.length} days, ${languages.length} languages).`);

  // avatar for the header face grid
  if (u.avatarUrl) {
    try {
      const a = await fetch(u.avatarUrl);
      if (a.ok) {
        const buf = Buffer.from(await a.arrayBuffer());
        writeFileSync(join(dataDir, "avatar.png"), buf);
        console.log(`Saved avatar (${buf.length} bytes).`);
      }
    } catch (e) {
      console.log("Avatar download failed, render will use a placeholder face:", e.message);
    }
  }
}

run().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
