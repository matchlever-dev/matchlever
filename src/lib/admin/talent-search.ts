import type { AdminTalentRow } from "@/lib/admin/demo";

type SearchField = {
  value: string | null | undefined;
  weight: number;
  phraseBonus?: number;
  prefixBonus?: number;
};

const WHITESPACE = /\s+/g;
const NON_ALPHANUMERIC = /[^a-z0-9]+/g;

function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(NON_ALPHANUMERIC, " ")
    .replace(WHITESPACE, " ")
    .trim();
}

function uniqueTokens(value: string): string[] {
  return [...new Set(normalizeSearchText(value).split(" ").filter(Boolean))];
}

function scoreField(query: string, tokens: string[], field: SearchField): {
  score: number;
  matchedTokens: Set<string>;
} {
  const normalized = normalizeSearchText(field.value);
  if (!normalized) return { score: 0, matchedTokens: new Set<string>() };

  let score = 0;
  const matchedTokens = new Set<string>();

  if (normalized.includes(query)) {
    score += field.phraseBonus ?? field.weight;
  }

  const fieldTokens = new Set(normalized.split(" ").filter(Boolean));

  for (const token of tokens) {
    if (fieldTokens.has(token)) {
      matchedTokens.add(token);
      score += field.weight;
      continue;
    }

    if (normalized.includes(token)) {
      matchedTokens.add(token);
      score += Math.max(1, Math.round(field.weight * 0.65));
    }
  }

  if (field.prefixBonus) {
    for (const token of tokens) {
      if (
        normalized.startsWith(`${token} `) ||
        normalized.startsWith(token)
      ) {
        score += field.prefixBonus;
      }
    }
  }

  return { score, matchedTokens };
}

export function filterAndRankAdminTalent(
  talent: AdminTalentRow[],
  keyword: string
): AdminTalentRow[] {
  const query = normalizeSearchText(keyword);
  if (!query) return talent;

  const tokens = uniqueTokens(query);

  return talent
    .map((row, index) => {
      const fields: SearchField[] = [
        {
          value: row.full_name,
          weight: 140,
          phraseBonus: 220,
          prefixBonus: 120,
        },
        {
          value: row.headline,
          weight: 90,
          phraseBonus: 140,
          prefixBonus: 40,
        },
        {
          value: row.selected_tagline,
          weight: 85,
          phraseBonus: 135,
        },
        {
          value: row.verified_skills.join(" "),
          weight: 95,
          phraseBonus: 150,
          prefixBonus: 30,
        },
        {
          value: row.sanitized_summary,
          weight: 80,
          phraseBonus: 140,
        },
        {
          value: row.raw_resume_text,
          weight: 72,
          phraseBonus: 120,
        },
        {
          value: [row.global_city, row.global_country].filter(Boolean).join(" "),
          weight: 18,
          phraseBonus: 28,
        },
        {
          value: row.email,
          weight: 12,
          phraseBonus: 20,
          prefixBonus: 8,
        },
        {
          value: row.linkedin_url,
          weight: 6,
          phraseBonus: 10,
        },
      ];

      let totalScore = 0;
      const matchedTokens = new Set<string>();

      for (const field of fields) {
        const result = scoreField(query, tokens, field);
        totalScore += result.score;
        result.matchedTokens.forEach((token) => matchedTokens.add(token));
      }

      const coverageScore =
        matchedTokens.size === tokens.length
          ? 120
          : matchedTokens.size * 20;

      return {
        row,
        index,
        score: totalScore + coverageScore,
        matchedTokenCount: matchedTokens.size,
      };
    })
    .filter((entry) => entry.matchedTokenCount > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.matchedTokenCount !== a.matchedTokenCount) {
        return b.matchedTokenCount - a.matchedTokenCount;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.row);
}

export const __private__ = {
  normalizeSearchText,
  uniqueTokens,
};
