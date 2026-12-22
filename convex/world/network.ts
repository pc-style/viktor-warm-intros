import type { Connection } from "../provider";
import { team, type Employee } from "../team";
import { facts } from "./companies.ts";
import { staff } from "./staff.ts";
import {
  alumni,
  cities,
  circles,
  schools,
  type Employer,
  type Row,
} from "./people.ts";

// Cities with a cover photo in static/.
const covers = new Set(["austin", "berlin", "london", "toronto"]);
const palette = [
  "#29468b",
  "#1f5c4d",
  "#7a3b2e",
  "#5b3f7a",
  "#8a5a12",
  "#2f5d73",
  "#7b2f52",
  "#44603a",
];
// Stable per seed, so a network looks the same on every import.
export const pick = (seed: string, from: number, to: number) =>
  from +
  ([...seed].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 9973, 7) %
    (to - from));

// Coworkers know people from the same former employer, school or community.
// The ten prospects with hand-written profiles live in provider.ts.
export function network(owner: string): Connection[] {
  if (!Object.hasOwn(team, owner)) return [];
  const employee = owner as Employee;
  const { previous, school, circles: joined } = staff[employee];
  return (Object.entries(alumni) as [Employer, Row[]][]).flatMap(
    ([employer, rows]) =>
      rows.flatMap(
        ([
          name,
          role,
          company,
          year,
          city,
          title,
          studied,
          degree,
          circle,
          post,
          { about, signal: evidence, suppression } = {},
        ]) => {
          const shared = (previous as string[]).find(
            (at) => at === employer || at === company,
          );
          const classmate = studied === school;
          const met = shared
            ? `Teammates at ${shared}.`
            : classmate
              ? `Both studied at ${schools[school]}.`
              : circle && (joined as string[]).includes(circle)
                ? `Met through ${circles[circle]}.`
                : null;
          if (!met) return [];
          const [signalKind, signalDays, signal] = evidence ?? [];
          const id = name.toLowerCase().replace(/[^a-z]+/g, "-");
          return {
            id,
            name,
            role,
            company,
            employee,
            met,
            about,
            signal,
            signalKind,
            signalDays,
            suppression,
            workedTogether: !!shared,
            overlapMonths: shared ? pick(id + employee, 4, 44) : undefined,
            // Teammates keep in touch, classmates less so, and the rest never wrote.
            lastContactDays: shared
              ? pick(employee + id, 12, 260)
              : classmate
                ? pick(employee + id, 370, 760)
                : undefined,
            location: cities[city],
            facts: facts[company],
            details: {
              city: covers.has(city) ? city : "",
              headline: `Previously ${title} at ${employer}`,
              color: palette[pick(company, 0, palette.length)],
              school: schools[studied],
              degree,
              previous: employer,
              title,
              year,
              followers: pick(name, 180, 6400).toLocaleString("en-US"),
              post,
            },
          };
        },
      ),
  );
}
