---
id: oca-ecosysteme
track: oca
order: 1
title: L'écosystème OCA
level: Intermédiaire
summary: Ce qu'est l'OCA, ses dépôts thématiques et les modules incontournables, les conventions (nommage, manifeste, readme, versions, commits), la qualité (pre-commit, pylint-odoo, CI, runboat), le cycle de contribution et la migration d'un module vers une nouvelle version.
---

L'offre précise : « la connaissance de l'écosystème des modules OCA sera un atout », et la coopérative utilise « la version Community d'Odoo maintenue par l'OCA ». Concrètement, ça veut dire : une bonne partie des fonctionnalités en production viennent de modules **OCA**, les modules maison suivent (ou gagnent à suivre) les **conventions OCA**, et chaque migration de version d'Odoo dépend du rythme de migration des modules OCA. Savoir **trouver** un module OCA, **le lire**, **le corriger** et **contribuer** est un vrai différenciateur en entretien.

## L'OCA en bref

L'**Odoo Community Association** (OCA) est une association à but non lucratif, fondée en 2013, qui fédère des intégrateurs, des freelances et des utilisateurs d'Odoo. Elle :

- maintient plusieurs **centaines de dépôts** et des milliers de modules libres (licences AGPL-3 ou LGPL-3) sur GitHub, organisation **`OCA`** ;
- maintient **OCB** (fork de Community avec correctifs) et **OpenUpgrade** (migration de bases entre versions majeures) ;
- organise la revue de code, l'intégration continue et la publication des modules (y compris sur PyPI) ;
- est organisée en équipes thématiques avec un **PSC** (*Project Steering Committee*) par domaine ; les membres se retrouvent aux **OCA Days**.

Pour une coopérative attachée au **logiciel libre** (c'est l'une des valeurs mises en avant dans l'offre), l'OCA est la façon de mutualiser : on corrige un module une fois, et toute la communauté en profite.

## Les dépôts et modules à connaître

Chaque dépôt regroupe les modules d'un domaine, avec **une branche par version** d'Odoo (`16.0`, `17.0`, `18.0`…).

| Dépôt | Exemples de modules |
| --- | --- |
| `server-tools`, `server-ux`, `server-env` | outils techniques, configuration par environnement, `base_technical_user`, améliorations d'ergonomie |
| `web` | widgets et ergonomie du client web (`web_responsive` selon les versions, `web_environment_ribbon`…) |
| `queue` | **`queue_job`** : tâches asynchrones en arrière-plan |
| `account-financial-tools`, `account-financial-reporting` | outils comptables, grand livre, balance, journaux |
| `mis-builder` | rapports financiers configurables (tableaux de bord, budgets) |
| `account-invoicing`, `account-payment`, `bank-payment` | facturation, paiements, prélèvements SEPA |
| `account-analytic` | outils de comptabilité analytique |
| `partner-contact` | enrichissements de `res.partner` (`partner_firstname`, contacts…) |
| `l10n-france` | localisation française (SIRET, FEC, TVA, Chorus Pro…) |
| `hr`, `project`, `contract`, `sale-workflow`, `purchase-workflow` | RH, projets, contrats récurrents, ventes, achats |
| `reporting-engine` | rapports XLSX, py3o (LibreOffice) |
| `social`, `mail` | messagerie, e-mails |
| `connector` | framework de synchronisation avec des systèmes externes |
| `OpenUpgrade` | scripts de migration des modules standard entre versions |

Pour savoir si un module existe : chercher sur GitHub dans l'organisation OCA, sur la boutique des applications Odoo (filtre auteur OCA), ou dans le tableau des modules en tête du README de chaque dépôt.

### Maturité d'un module

La clé `development_status` du manifeste indique la maturité : **Alpha**, **Beta**, **Production/Stable**, **Mature**. Elle s'affiche sous forme de badge dans le README. Un module Alpha ne doit pas être utilisé en production sans l'avoir audité.

## Les conventions OCA

### Nommage des modules

- **Singulier** (`sale_order_type`, pas `sale_orders_type`).
- Un module qui **étend** un module Odoo est **préfixé** par celui-ci : `mail_forward`, `account_invoice_…`.
- Un module de base pour d'autres : préfixe `base_`.
- Une localisation : `l10n_<code pays>_…` (`l10n_fr_…`).
- Combinaison d'un module Odoo et d'un module OCA : le nom Odoo d'abord (`crm_partner_firstname`).

### Le manifeste

```python
{
    "name": "Cooperative Activity",
    "version": "17.0.1.0.0",
    "category": "Cooperative",
    "summary": "Track the activities of the cooperative's entrepreneurs",
    "author": "Coopaname, Odoo Community Association (OCA)",
    "maintainers": ["ton-pseudo-github"],
    "website": "https://github.com/OCA/<depot>",
    "license": "AGPL-3",
    "development_status": "Beta",
    "depends": ["account", "mail"],
    "data": [...],
    "installable": True,
}
```

- `author` doit se terminer par `, Odoo Community Association (OCA)`.
- `website` pointe vers le dépôt OCA (`https://github.com/OCA/<depot>`).
- `license` est obligatoire (AGPL-3 le plus souvent, LGPL-3 pour du code destiné à être réutilisé plus librement). On garde la licence d'origine d'un code repris d'Odoo SA.
- `maintainers` : les pseudos GitHub notifiés sur les PR du module.
- Version : `<version Odoo>.<x>.<y>.<z>` en *semver* : `x` pour un changement incompatible (modèle de données, vues, migration nécessaire), `y` pour une nouvelle fonctionnalité, `z` pour un correctif.

### Le dossier `readme/`

On n'écrit **pas** le `README.rst` du module à la main : il est **généré** par l'outil `oca-gen-addon-readme` (lancé par pre-commit) à partir de fragments dans `readme/` : `DESCRIPTION`, `USAGE`, `CONFIGURE`, `CONTRIBUTORS`, `ROADMAP`, `HISTORY`… (en `.rst`, ou en `.md` avec les versions récentes des outils). Le README généré contient les badges, les crédits et les liens.

### Structure et code

- Un fichier par modèle (`models/res_partner.py`), vues par modèle (`views/res_partner_views.xml`).
- Dans une classe de modèle, un ordre fixe : attributs privés (`_name`, `_inherit`, `_description`…), champs, méthodes de calcul (dans l'ordre des champs), onchange, contraintes, surcharges CRUD, actions, autres méthodes.
- Les valeurs par défaut via `lambda self: ...`.
- XML ids nommés selon des conventions (`<modele>_view_form`, `<modele>_action`, `<modele>_menu`…).
- Pas de logo ni de marque d'entreprise dans les modules : les crédits passent par `author` et `CONTRIBUTORS`.

## Qualité : pre-commit, lint, CI

Chaque dépôt OCA est généré à partir du **template** `oca-addons-repo-template` (outil **Copier**), qui fournit la configuration `pre-commit` et la CI :

```bash
pre-commit install          # une fois après le clone
pre-commit run -a           # tout vérifier
```

Les hooks typiques : **Ruff** (ou flake8/isort/black selon l'ancienneté du dépôt), **pylint-odoo** (règles spécifiques à Odoo : SQL non paramétré, manifeste incomplet, traductions mal formées, `print`…), **prettier** (XML, JS), génération du README et de l'icône.

Sur chaque pull request, la CI (GitHub Actions) :

1. installe les modules modifiés et leurs dépendances sur une base vierge ;
2. lance les tests et mesure la **couverture** ;
3. vérifie pre-commit.

**Runboat** construit en plus une **instance de test** jetable de la PR, accessible depuis le navigateur : les relecteurs fonctionnels peuvent essayer le module sans rien installer.

## Contribuer

Le flux est celui de GitHub :

```bash
# fork de OCA/partner-contact sur ton compte, puis :
git clone git@github.com:ton-pseudo/partner-contact.git
cd partner-contact
git remote add oca https://github.com/OCA/partner-contact.git
git fetch oca
git switch -c 17.0-fix-partner_xyz-email oca/17.0
# … corrections, tests …
git commit -m "[FIX] partner_xyz: keep email when merging contacts"
git push -u origin 17.0-fix-partner_xyz-email
# ouvrir la PR vers OCA/partner-contact, branche 17.0
```

### Messages de commit

- En **anglais**, à l'impératif présent, résumé court.
- Format : `[TAG] module: résumé`, avec les tags des guidelines Odoo : `[FIX]` correctif, `[IMP]` amélioration, `[ADD]` nouveau module, `[REM]` suppression, `[REF]` refactoring, `[MOV]` déplacement, `[REV]` revert, `[I18N]` traductions, et `[MIG]` (spécifique OCA) pour une migration.
- **Un commit par changement logique** ; pas de commits « fix pep8 » ou « review » empilés dans une PR : on les fusionne (*squash*) avant la fusion.
- Un titre de PR courant : `[17.0][FIX] partner_xyz: keep email when merging contacts`.

### Revue et fusion

- Toute PR est relue par des pairs ; au moins une revue doit venir d'un membre du PSC ou d'un mainteneur ayant les droits d'écriture.
- Les relecteurs indiquent le type de revue (code, fonctionnelle, tests).
- La fusion est faite par le **bot** de l'OCA, sur commande d'un mainteneur dans un commentaire, par exemple `/ocabot merge patch` (ou `minor`, `major`) : le bot incrémente la version du module en conséquence, regénère le README et fusionne si la CI est verte.

Relire les PR des autres est aussi une contribution, et la meilleure façon d'apprendre les conventions.

## Migrer un module vers une nouvelle version

Chaque version d'Odoo a sa page de suivi « Migration to version X » dans le wiki de `OCA/maintainer-tools`, et un ticket de suivi des migrations par dépôt. Pour migrer `partner_xyz` de 16.0 vers 17.0 en **conservant l'historique Git** du module :

```bash
git fetch oca
git switch -c 17.0-mig-partner_xyz oca/17.0
git format-patch --keep-subject --stdout oca/17.0..oca/16.0 -- partner_xyz | git am -3 --keep
pre-commit run -a                                          # corrige le style aux normes de 17.0
git commit -am "[IMP] partner_xyz: pre-commit auto fixes" --no-verify
# … adaptations du code, puis :
git commit -m "[MIG] partner_xyz: Migration to 17.0"
```

L'outil **odoo-module-migrator** (OCA) automatise une partie des changements mécaniques d'une version à l'autre (par exemple `attrs` → expressions en 17, `tree` → `list` en 18). Le reste se fait à la main, en lisant les notes de version d'Odoo et le code des modules dont on dépend : `installable` remis à `True`, version du manifeste `17.0.1.0.0`, vues adaptées, tests qui passent.

Côté **base de données**, la migration d'une instance entre versions majeures se fait avec **OpenUpgrade** (scripts pour les modules standard) plus les scripts `migrations/` des modules OCA et maison. C'est le gros chantier récurrent de toute structure en Community : il faut des **bases de test**, des **répétitions** et un plan de retour arrière.

## Pourquoi c'est un atout pour le poste

- Avant d'écrire un module maison, **chercher s'il existe un module OCA** évite de maintenir seul du code que la communauté maintient déjà.
- Écrire les modules maison **aux normes OCA** (structure, tests, pre-commit) les rend plus faciles à migrer, et éventuellement **publiables** s'ils sont génériques.
- Contribuer les correctifs en amont évite de garder des patches locaux à réappliquer à chaque migration.

<!-- QUIZ -->

### Que signifie OCA ?
- [ ] Odoo Cloud Application
- [x] Odoo Community Association
- [ ] Open Code Alliance
- [ ] Odoo Certified Addons
> Association à but non lucratif qui maintient des centaines de dépôts de modules libres, OCB et OpenUpgrade.
[doc]: OCA — site officiel (EN) | https://odoo-community.org/
[niveau]: facile

### Où sont hébergés les modules OCA ?
- [ ] Sur un serveur privé de l'OCA
- [x] Sur GitHub, dans l'organisation `OCA`, un dépôt par domaine et une branche par version d'Odoo
- [ ] Uniquement sur l'App Store d'Odoo
- [ ] Dans le dépôt `odoo/odoo`
> Ils sont aussi référencés sur la boutique d'applications Odoo et publiés sur PyPI.
[doc]: OCA — organisation GitHub (EN) | https://github.com/OCA
[niveau]: facile

### Quelle chaîne doit terminer la clé `author` d'un module OCA ?
- [ ] `(OCA)`
- [x] `, Odoo Community Association (OCA)`
- [ ] `, Odoo S.A.`
- [ ] Aucune, la clé est libre
> Par exemple `"author": "Coopaname, Odoo Community Association (OCA)"`. La CI (pylint-odoo) le vérifie.
[doc]: OCA — Guidelines, modules (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#modules
[niveau]: facile

### Selon les conventions OCA, comment nommer un module qui étend le module `mail` pour transférer des messages ?
- [ ] `forward_mails`
- [x] `mail_forward`
- [ ] `oca_mail_forward`
- [ ] `MailForward`
> On préfixe par le module étendu, et on utilise le singulier. Les localisations sont préfixées `l10n_<pays>_`, les modules de base `base_`.
[doc]: OCA — Guidelines, modules (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#modules
[niveau]: facile

### Dans un module OCA, comment modifier le contenu du `README.rst` ?
- [ ] En éditant `README.rst` directement
- [x] En modifiant les fragments du dossier `readme/` (DESCRIPTION, USAGE, CONTRIBUTORS…) : le README est généré par `oca-gen-addon-readme`
- [ ] En modifiant la clé `description` du manifeste
- [ ] En éditant la page du module sur GitHub
> Le README généré inclut badges, crédits et liens ; une modification manuelle serait écrasée au prochain passage de pre-commit ou du bot.
[doc]: OCA — maintainer-tools, oca-gen-addon-readme (EN) | https://github.com/OCA/maintainer-tools
[niveau]: intermédiaire

### Un correctif de bug sans changement de modèle de données : quel incrément de version, selon les conventions OCA ?
- [ ] `17.0.1.0.0` → `17.0.2.0.0`
- [ ] `17.0.1.0.0` → `17.0.1.1.0`
- [x] `17.0.1.0.0` → `17.0.1.0.1`
- [ ] `17.0.1.0.0` → `18.0.1.0.0`
> `x.y.z` suit *major.minor.patch* : patch pour un correctif, minor pour une fonctionnalité compatible, major pour un changement de modèle ou de vues nécessitant une migration. En pratique, le bot fait l'incrément avec `/ocabot merge patch`.
[doc]: OCA — Guidelines, version numbers (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#version-numbers
[niveau]: intermédiaire

### Quel message de commit respecte les conventions OCA ?
- [ ] `fix bug`
- [ ] `Correction de l'e-mail lors de la fusion`
- [x] `[FIX] partner_xyz: keep email when merging contacts`
- [ ] `partner_xyz - FIXED the email bug!!`
> Tag entre crochets, nom du module, résumé court en anglais à l'impératif. Le corps du message explique le pourquoi.
[doc]: OCA — Guidelines, commit message (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#commit-message
[niveau]: facile

### Quel tag de commit l'OCA ajoute-t-il à ceux des guidelines Odoo ?
- [ ] `[ADD]`
- [ ] `[IMP]`
- [x] `[MIG]`
- [ ] `[FIX]`
> `[MIG]` signale la migration d'un module vers une nouvelle version d'Odoo. Les autres (`[FIX]`, `[IMP]`, `[ADD]`, `[REF]`, `[REM]`…) viennent des guidelines Git d'Odoo.
[doc]: OCA — Guidelines, commit message (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#commit-message
[niveau]: intermédiaire

### Ta PR contient trois commits : « [IMP] module: add field », « fix pep8 » et « review ». Que faut-il faire avant la fusion ?
- [ ] Rien
- [x] Fusionner (squash) les commits de correction dans le commit fonctionnel : un commit par changement logique
- [ ] Supprimer la PR et en ouvrir une autre
- [ ] Ajouter un commit « final »
> Les guidelines demandent un historique propre : les retouches de style ou de revue sont intégrées au commit qu'elles corrigent (`git commit --fixup` puis `git rebase -i --autosquash`).
[doc]: OCA — Guidelines, commit message (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#commit-message
[niveau]: intermédiaire

### À quoi sert Runboat dans l'écosystème OCA ?
- [ ] À lancer les tests unitaires
- [x] À construire une instance Odoo de démonstration pour chaque pull request, testable dans le navigateur
- [ ] À publier les modules sur PyPI
- [ ] À traduire les modules
> Les relecteurs fonctionnels peuvent essayer le module modifié sans rien installer. Les tests et la couverture sont gérés par la CI GitHub Actions.
[doc]: OCA — Runboat (EN) | https://github.com/sbidoul/runboat
[niveau]: intermédiaire

### Que fait pylint-odoo ?
- [ ] Il formate le XML
- [x] Il ajoute à pylint des règles propres à Odoo (manifeste, SQL non paramétré, traductions, mauvaises pratiques ORM…)
- [ ] Il migre automatiquement les modules
- [ ] Il compile les assets JavaScript
> Il est lancé par pre-commit et par la CI des dépôts OCA. Une règle violée fait échouer la PR.
[doc]: OCA — pylint-odoo (EN) | https://github.com/OCA/pylint-odoo
[niveau]: facile

### Comment la fusion d'une PR est-elle déclenchée dans un dépôt OCA ?
- [ ] Le contributeur clique sur « Merge »
- [x] Un mainteneur commente une commande du bot, par exemple `/ocabot merge patch`, et le bot fusionne si la CI est verte, en incrémentant la version
- [ ] La PR est fusionnée automatiquement après 7 jours
- [ ] Par e-mail à l'OCA
> Le niveau (`patch`, `minor`, `major`, `nobump`) détermine l'incrément de version du module.
[doc]: OCA — oca-github-bot (EN) | https://github.com/OCA/oca-github-bot
[niveau]: intermédiaire

### Lors de la migration d'un module de 16.0 vers 17.0, pourquoi utiliser `git format-patch … | git am` plutôt que copier le dossier ?
- [ ] C'est plus rapide
- [x] Pour conserver l'historique Git du module (auteurs, messages) sur la nouvelle branche
- [ ] Pour que pre-commit ne s'exécute pas
- [ ] Ce n'est pas recommandé
> La procédure du wiki OCA rejoue les commits du module, puis applique les corrections automatiques de pre-commit, puis le commit `[MIG]`.
[doc]: OCA — maintainer-tools wiki, Migration (EN) | https://github.com/OCA/maintainer-tools/wiki#migration
[niveau]: avancé

### Quel outil OCA automatise une partie des changements mécaniques lors d'une migration de module ?
- [ ] OpenUpgrade
- [x] odoo-module-migrator
- [ ] Runboat
- [ ] Copier
> Il applique des remplacements connus d'une version à l'autre (syntaxe des vues, API dépréciées). OpenUpgrade, lui, migre les **données** d'une base entre versions majeures.
[doc]: OCA — odoo-module-migrator (EN) | https://github.com/OCA/odoo-module-migrator
[niveau]: avancé

### Quelle est la différence entre OpenUpgrade et les scripts `migrations/` d'un module ?
- [ ] Aucune
- [x] OpenUpgrade migre une base entre versions majeures d'Odoo pour les modules standard ; les scripts `migrations/` d'un module gèrent ses propres évolutions de données
- [ ] OpenUpgrade migre le code des modules
- [ ] Les scripts `migrations/` ne servent qu'aux tests
> Une migration complète d'instance combine les deux, plus la migration du code des modules (OCA et maison) vers la nouvelle version.
[doc]: OCA — OpenUpgrade (EN) | https://oca.github.io/OpenUpgrade/
[niveau]: intermédiaire

### Quel module OCA permet d'exécuter des traitements longs en arrière-plan (tâches asynchrones) ?
- [ ] `base_cron`
- [x] `queue_job` (dépôt `queue`)
- [ ] `web_async`
- [ ] `mis_builder`
> Une méthode décorée ou appelée via `with_delay()` est mise en file et exécutée par des workers dédiés, avec reprise sur erreur. Très utilisé pour les imports et synchronisations.
[doc]: OCA — queue_job (EN) | https://github.com/OCA/queue/tree/17.0/queue_job
[niveau]: avancé

### Dans quel dépôt OCA chercher des modules de localisation française (FEC, SIRET, TVA…) ?
- [ ] `server-tools`
- [x] `l10n-france`
- [ ] `account-france`
- [ ] `french-tools`
> Les dépôts de localisation sont nommés `l10n-<pays>` et leurs modules `l10n_<code>_…`.
[doc]: OCA — l10n-france (EN) | https://github.com/OCA/l10n-france
[niveau]: facile

### Avant de développer un module maison, quel réflexe adopter dans un environnement Community + OCA ?
- [ ] Développer directement, c'est plus rapide
- [x] Chercher si un module OCA couvre déjà le besoin (ou presque), pour l'utiliser, l'étendre ou y contribuer
- [ ] Acheter l'équivalent Enterprise
- [ ] Copier le code d'un module OCA dans le module maison
> Un module mutualisé est maintenu et migré par la communauté. Copier son code crée une dette à maintenir seul (et pose des questions de licence).
[doc]: OCA — Guidelines, review (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#review
[niveau]: facile

### Que signifie la valeur `"Alpha"` de la clé `development_status` ?
- [ ] Le module est le plus stable
- [x] Le module est à un stade précoce : fonctionnalités ou API susceptibles de changer, à auditer avant un usage en production
- [ ] Le module est déprécié
- [ ] Le module est réservé aux membres de l'OCA
> Les niveaux sont Alpha, Beta, Production/Stable et Mature, affichés en badge dans le README.
[doc]: OCA — Niveaux de maturité des modules (EN) | https://odoo-community.org/page/development-status
[niveau]: intermédiaire
