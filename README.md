# Parcours Python & Odoo

Tutoriel + quiz en français pour monter en compétence sur **Python**, l'**orienté objet**, **Flask/Django**, **Odoo** et l'écosystème **OCA**, jusqu'au niveau attendu pour un poste de **développeur·euse Python / Odoo junior+ à intermédiaire** (1 à 3 ans d'expérience).

- 15 étapes progressives (Python → Flask & Django → Odoo → OCA & métier), toutes accessibles librement
- Un cours par étape, puis un quiz tiré au hasard dans un pool de questions (plus de 260 au total)
- Chaque réponse est expliquée, avec un lien vers la documentation (en français quand elle existe)
- Trois niveaux de difficulté (facile, intermédiaire, avancé) et un mode progressif qui débloque le niveau suivant au fil des réussites
- Tirage pondéré : les questions jamais vues et celles ratées reviennent en priorité
- Examen blanc mélangeant les parcours
- Progression stockée dans le navigateur (localStorage)

## Le poste visé

Le contenu est calé sur une offre de développeur·euse Odoo à temps partiel (2 jours/semaine) dans une coopérative : Python et POO maîtrisés, idéalement Flask, Django ou Odoo, connaissance des modules OCA appréciée, Git, Debian, idéalement Docker. Le salaire (1 310 € brut/mois pour 0,4 ETP, soit environ 39 k€ brut/an en équivalent temps plein) et le « à partir de 1 an d'expérience » situent le niveau attendu entre junior confirmé et intermédiaire : l'étape OCA 02 détaille ce raisonnement.

Les exemples Odoo suivent les versions 17 et 18, en signalant les différences avec 16 et 19 (`attrs` supprimé en 17, `<tree>` devenu `<list>` en 18, `models.Constraint` en 19…).

## Lancer

```bash
npm install
npm run dev
```

`npm run build` vérifie le contenu (`npm run check`), les types, puis construit le site statique dans `dist/`.

## Ajouter du contenu

Chaque étape est un fichier Markdown dans `src/content/<parcours>/`. Le cours est en haut, les questions après `<!-- QUIZ -->` :

```markdown
### Énoncé (blocs de code autorisés)
- [ ] mauvaise réponse
- [x] bonne réponse          (plusieurs [x] = choix multiples)
> Explication (obligatoire)
[doc]: Libellé du lien | https://lien-vers-la-doc   (obligatoire, plusieurs possibles)
[niveau]: facile             (optionnel : facile | intermédiaire | avancé ; intermédiaire par défaut)
```

Parcours disponibles (`track` dans le frontmatter) : `python`, `web`, `odoo`, `oca`.

En mode **Progressive** (par défaut sur le quiz d'une étape), un niveau n'est proposé qu'une fois 60 % des questions du niveau précédent réussies. Chaque série est ordonnée du plus facile au plus difficile.

## Déploiement

Le workflow `.github/workflows/deploy.yml` publie sur GitHub Pages à chaque push sur `main` (activer *Settings → Pages → Source : GitHub Actions*).
