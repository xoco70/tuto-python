import { parseModule } from './parser.ts';
import type { Module, Track, TrackId } from './types.ts';

export const TRACKS: Track[] = [
  {
    id: 'python',
    title: 'Python',
    color: '#3776ab',
    description: "Le langage et l'orienté objet : types, fonctions, classes, héritage, générateurs, outillage.",
  },
  {
    id: 'web',
    title: 'Flask & Django',
    color: '#0c8a5f',
    description: 'Le web en Python : HTTP, WSGI, Flask, puis Django (ORM, migrations, admin, sécurité).',
  },
  {
    id: 'odoo',
    title: 'Odoo',
    color: '#714b67',
    description: 'Le framework métier : modules, ORM, héritage, vues, sécurité, données et tests.',
  },
  {
    id: 'oca',
    title: 'OCA & métier',
    color: '#d9822b',
    description: "L'écosystème OCA, Git, Debian, Docker, PostgreSQL et la préparation de l'entretien.",
  },
];

const trackOrder: Record<TrackId, number> = Object.fromEntries(
  TRACKS.map((track, index) => [track.id, index]),
) as Record<TrackId, number>;

const files = import.meta.glob('../content/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const MODULES: Module[] = Object.entries(files)
  .map(([path, raw]) => parseModule(raw, path))
  .sort((a, b) => trackOrder[a.track] - trackOrder[b.track] || a.order - b.order)
  .map((module, index) => ({ ...module, step: index + 1 }));

export const ALL_QUESTIONS = MODULES.flatMap((module) => module.questions);

export function findModule(id: string): Module | undefined {
  return MODULES.find((module) => module.id === id);
}

export function trackOf(id: TrackId): Track {
  return TRACKS.find((track) => track.id === id)!;
}
