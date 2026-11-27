---
id: odoo-architecture
track: odoo
order: 1
title: Architecture d'Odoo et premier module
level: Intermédiaire
summary: Ce qu'est Odoo (Community, Enterprise, OCB), l'architecture serveur/PostgreSQL/client, addons_path, structure d'un module, manifeste, odoo-bin (install, update, dev, shell) et cycle des versions.
---

Le poste consiste à **développer et maintenir des modules Odoo** pour la gestion d'une coopérative, sur la version **Community maintenue par l'OCA**. Avant d'écrire une ligne de code, il faut savoir comment Odoo est construit, comment il charge un module, et quelles commandes on tape cent fois par jour.

## Odoo en une phrase

Odoo est un **ERP** (gestion commerciale, comptabilité, stock, RH, projets…) écrit en **Python**, avec une base **PostgreSQL**, un **ORM** maison, et une interface web générée à partir de **vues XML** déclaratives et d'un framework JavaScript maison (**OWL**).

### Community, Enterprise, OCB

- **Odoo Community** : le cœur open source (licence **LGPL-3**), sur GitHub `odoo/odoo`.
- **Odoo Enterprise** : modules propriétaires payants ajoutés par-dessus (comptabilité complète, studio, etc.).
- **OCB** (*Odoo Community Backports*) : un **fork** de Community maintenu par l'**OCA**, qui intègre plus vite les correctifs et quelques rétroportages. Quand une structure dit utiliser « Odoo Community maintenu par l'OCA », il s'agit souvent d'OCB + des modules OCA.
- Les fonctionnalités absentes de Community (rapports comptables avancés, etc.) sont souvent couvertes par des **modules OCA** (`account-financial-reporting`, `mis-builder`…).

### Versions

Une version majeure par an, à l'automne : **17.0** (2023), **18.0** (2024), **19.0** (2025)… Odoo SA maintient les trois dernières. Chaque version casse un peu l'API, et l'écosystème OCA migre ses modules version par version : une structure qui dépend de nombreux modules OCA reste souvent une ou deux versions derrière la dernière sortie. **Demande toujours la version utilisée** : les exemples de ce parcours suivent Odoo 17/18, en signalant les différences importantes.

## Architecture

```text
Navigateur (client web OWL)
      │  JSON-RPC (HTTP)
      ▼
Serveur Odoo (Python, WSGI, Werkzeug)  ── port 8069 (+ 8072 websocket en mode workers)
      │  ORM → SQL (psycopg2)
      ▼
PostgreSQL  (une base = une instance Odoo complète)
      +
Filestore (pièces jointes, sur disque)
```

- Le serveur est **multi-base** : chaque base PostgreSQL est une instance indépendante (ses modules installés, ses données). Pour chaque base chargée, Odoo construit un **registre** (*registry*) : la table de tous les modèles, assemblés à partir des modules installés.
- Les pièces jointes sont dans le **filestore** (dossier `filestore/<base>` dans le `data_dir`). Une sauvegarde = base **+** filestore.
- Les tâches planifiées sont des enregistrements `ir.cron`, exécutés par des threads ou processus dédiés.
- En production : mode **multi-processus** (`--workers=N`), derrière Nginx.

## Les addons et l'`addons_path`

Un **module** (ou *addon*) est un dossier. Odoo cherche les modules dans tous les dossiers listés dans `addons_path` :

```ini
; odoo.conf
[options]
addons_path = /opt/odoo/odoo/addons,/opt/odoo/addons,/opt/oca/server-tools,/opt/oca/web,/opt/coopaname/addons
db_host = localhost
db_user = odoo
admin_passwd = un-mot-de-passe-maitre-fort
data_dir = /var/lib/odoo
```

Chaque dépôt OCA (`server-tools`, `web`, `account-financial-tools`…) est un dossier de modules à ajouter à l'`addons_path`. Un module présent sur le disque n'est pas installé pour autant : il faut l'**installer** dans une base.

## Structure d'un module

```text
cooperative_activity/
├── __init__.py                  # from . import models, wizards
├── __manifest__.py              # métadonnées du module
├── models/
│   ├── __init__.py
│   ├── cooperative_activity.py
│   └── res_partner.py           # extension d'un modèle existant
├── views/
│   ├── cooperative_activity_views.xml
│   └── menus.xml
├── security/
│   ├── security.xml             # groupes, règles d'enregistrement
│   └── ir.model.access.csv      # droits d'accès par modèle
├── data/                        # données chargées à l'installation (séquences, crons…)
├── demo/                        # données de démonstration
├── wizards/                     # assistants (TransientModel)
├── report/                      # rapports QWeb (PDF)
├── i18n/fr.po                   # traductions
├── static/description/icon.png
├── tests/
└── readme/                      # fragments de README (convention OCA)
```

Conventions : un fichier Python par modèle, nommé d'après le modèle (`res.partner` → `res_partner.py`) ; les vues dans `<modele>_views.xml`.

## Le manifeste

```python
# __manifest__.py
{
    "name": "Activités de la coopérative",
    "summary": "Suivi des activités des entrepreneur·es",
    "version": "17.0.1.0.0",            # version d'Odoo + version du module
    "category": "Cooperative",
    "author": "Coopaname, Odoo Community Association (OCA)",
    "website": "https://github.com/OCA/...",
    "license": "AGPL-3",
    "depends": ["base", "mail", "account"],
    "data": [
        "security/security.xml",
        "security/ir.model.access.csv",
        "views/cooperative_activity_views.xml",
        "views/menus.xml",
    ],
    "demo": ["demo/cooperative_activity_demo.xml"],
    "external_dependencies": {"python": ["phonenumbers"]},
    "installable": True,
    "application": False,
}
```

- `depends` : les modules nécessaires. Ils sont installés automatiquement, et **chargés avant** le tien (ce qui détermine l'ordre d'héritage).
- `data` : fichiers XML/CSV chargés **dans l'ordre de la liste**. Un fichier qui référence un groupe ou une action doit venir **après** le fichier qui la définit.
- `demo` : chargé seulement si la base a été créée avec les données de démo.
- `version` : la convention OCA est `<version Odoo>.<majeur>.<mineur>.<correctif>` (`17.0.1.2.0`). Incrémenter la version déclenche les **scripts de migration** du module.

## odoo-bin : les commandes du quotidien

```bash
./odoo-bin -c odoo.conf -d coop_dev -i cooperative_activity       # installer
./odoo-bin -c odoo.conf -d coop_dev -u cooperative_activity       # mettre à jour
./odoo-bin -c odoo.conf -d coop_dev --dev=all                     # mode développeur
./odoo-bin -c odoo.conf -d coop_dev -u cooperative_activity --stop-after-init   # MAJ puis arrêt (scripts, CI)
./odoo-bin -c odoo.conf -d coop_test -i cooperative_activity --test-tags /cooperative_activity --stop-after-init
./odoo-bin shell -c odoo.conf -d coop_dev                          # console Python avec `env`
./odoo-bin scaffold mon_module ./addons                            # génère un squelette
```

| Ce que tu as modifié | Ce qu'il faut faire |
| --- | --- |
| Code Python d'une méthode | **redémarrer** le serveur (ou `--dev=reload`) |
| Nouveau champ, nouveau modèle | redémarrer **et** mettre à jour le module (`-u`) pour modifier la base |
| Vue XML, données, droits | mettre à jour le module (`-u`) ; `--dev=xml` relit les vues sans mise à jour |
| Manifeste (`data`, `depends`) | mettre à jour le module (`-u`) |

`--dev=all` active le rechargement du Python, la relecture des vues XML depuis le disque, et le débogueur en cas d'erreur. Côté navigateur, le **mode développeur** (`?debug=1` dans l'URL) affiche les noms techniques des champs, les vues, les métadonnées.

### Le shell

```python
>>> partenaires = env["res.partner"].search([("is_company", "=", True)], limit=5)
>>> partenaires.mapped("name")
>>> partenaires[0].write({"comment": "test"})
>>> env.cr.commit()      # sans commit, tout est annulé à la sortie du shell
```

C'est l'outil idéal pour explorer les données, tester une requête ORM, ou corriger un lot d'enregistrements… avec prudence en production.

## Où trouver l'information

- Le **code source** d'Odoo est la meilleure documentation : quand tu étends `account.move`, lis `addons/account/models/account_move.py`.
- La documentation développeur officielle (en anglais, partiellement traduite) et son tutoriel *Server framework 101*.
- Les modules OCA du même domaine : quelqu'un a souvent déjà résolu ton problème.

<!-- QUIZ -->

### Quelle base de données Odoo utilise-t-il ?
- [ ] MySQL
- [x] PostgreSQL
- [ ] SQLite
- [ ] MongoDB
> Odoo ne supporte que PostgreSQL. L'ORM génère du SQL PostgreSQL et s'appuie sur ses fonctionnalités (transactions, verrous, JSONB, etc.).
[doc]: Odoo — Installation depuis les sources | https://www.odoo.com/documentation/18.0/fr/administration/on_premise/source.html
[niveau]: facile

### Quelle est la licence d'Odoo Community ?
- [ ] GPL-2
- [ ] MIT
- [x] LGPL-3
- [ ] Propriétaire
> Community est sous LGPL-3 ; les modules Enterprise sont propriétaires. Les modules OCA sont en général sous AGPL-3 ou LGPL-3.
[doc]: Odoo — Licences | https://www.odoo.com/documentation/18.0/fr/legal/licenses.html
[niveau]: facile

### Qu'est-ce qu'OCB ?
- [ ] La version Enterprise d'Odoo
- [x] Odoo Community Backports : un fork de Odoo Community maintenu par l'OCA, avec des correctifs intégrés plus rapidement
- [ ] Un outil de migration
- [ ] Un module de comptabilité
> OCB suit de près la branche officielle et reste compatible avec elle. Beaucoup d'intégrateurs « Community + OCA » l'utilisent comme base.
[doc]: OCA — Dépôt OCB (EN) | https://github.com/OCA/OCB
[niveau]: facile

### Quel fichier est obligatoire pour qu'Odoo reconnaisse un dossier comme module ?
- [ ] `setup.py`
- [x] `__manifest__.py`
- [ ] `module.xml`
- [ ] `odoo.conf`
> Avec `__init__.py` (le module est aussi un package Python). Le manifeste décrit le nom, la version, les dépendances et les fichiers de données.
[doc]: Odoo — Manifeste du module | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/module.html
[niveau]: facile

### Que contient l'option `addons_path` ?
- [ ] La liste des modules installés
- [x] La liste des dossiers dans lesquels Odoo cherche les modules disponibles
- [ ] Le chemin du filestore
- [ ] L'URL du dépôt Git
> Chaque dépôt OCA cloné est un dossier de modules à ajouter. Être dans l'`addons_path` rend un module **disponible**, pas installé.
[doc]: Odoo — Interface en ligne de commande, addons-path | https://www.odoo.com/documentation/18.0/fr/developer/reference/cli.html
[niveau]: facile

### Quelle option d'`odoo-bin` met à jour un module déjà installé ?
- [ ] `-i mon_module`
- [x] `-u mon_module`
- [ ] `--update-all`
- [ ] `--reload`
> `-i` installe, `-u` met à jour (relit les modèles, les fichiers de données et applique les scripts de migration). `-u all` met à jour tous les modules (long).
[doc]: Odoo — Interface en ligne de commande | https://www.odoo.com/documentation/18.0/fr/developer/reference/cli.html
[niveau]: facile

### Tu as ajouté un nouveau champ stocké à un modèle. Que faut-il faire pour qu'il apparaisse en base ?
- [ ] Rien, Odoo le détecte à chaud
- [ ] Redémarrer PostgreSQL
- [x] Redémarrer le serveur Odoo et mettre à jour le module (`-u`)
- [ ] Vider le cache du navigateur
> Le redémarrage recharge le code Python ; la mise à jour du module fait créer la colonne par l'ORM. Pour une simple modification de méthode, un redémarrage suffit.
[doc]: Odoo — Tutoriel, les modèles | https://www.odoo.com/documentation/18.0/fr/developer/tutorials/server_framework_101/03_basicmodel.html
[niveau]: intermédiaire

### Dans quel ordre sont chargés les fichiers listés dans `data` du manifeste ?
- [ ] Par ordre alphabétique
- [x] Dans l'ordre de la liste
- [ ] Les XML avant les CSV
- [ ] Dans un ordre aléatoire
> D'où l'ordre habituel : groupes (`security.xml`), droits (`ir.model.access.csv`) qui référencent ces groupes, vues, actions, puis menus qui référencent les actions.
[doc]: Odoo — Manifeste, clé data | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/module.html#manifest
[niveau]: intermédiaire

### Que se passe-t-il pour les modules listés dans `depends` ?
- [x] Ils sont installés automatiquement avec ton module s'ils ne le sont pas déjà
- [x] Ils sont chargés avant ton module, ce qui fixe l'ordre d'héritage des modèles
- [ ] Ils sont mis à jour à chaque redémarrage
- [ ] Ils sont seulement documentaires
> Le graphe de dépendances détermine l'ordre de chargement, donc le MRO des modèles étendus : ta surcharge passe après celles de tes dépendances.
[doc]: Odoo — Manifeste, clé depends | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/module.html#manifest
[niveau]: intermédiaire

### Que faut-il sauvegarder pour pouvoir restaurer une instance Odoo complète ?
- [ ] La base PostgreSQL seulement
- [x] La base PostgreSQL et le filestore (pièces jointes)
- [ ] Le dossier des addons
- [ ] Le fichier `odoo.conf`
> Les pièces jointes (factures PDF, images, documents) sont stockées sur disque, référencées par la base. Sans filestore, les enregistrements `ir.attachment` pointent dans le vide.
[doc]: Odoo — Gestion des bases de données | https://www.odoo.com/documentation/18.0/fr/administration/on_premise/deploy.html
[niveau]: intermédiaire

### Dans `odoo-bin shell`, tu modifies des enregistrements puis tu quittes. Que deviennent les modifications ?
- [ ] Elles sont enregistrées automatiquement
- [x] Elles sont annulées, sauf si tu as appelé `env.cr.commit()`
- [ ] Elles sont enregistrées au prochain démarrage
- [ ] Elles sont stockées dans un fichier temporaire
> Le shell travaille dans une transaction. C'est rassurant pour explorer, mais une correction de données exige un `commit` explicite.
[doc]: Odoo — Interface en ligne de commande, shell | https://www.odoo.com/documentation/18.0/fr/developer/reference/cli.html#shell
[niveau]: intermédiaire

### Que fait `--dev=all` ?
- [ ] Il installe tous les modules
- [x] Il active les options de développement : rechargement du Python modifié, relecture des vues XML depuis le disque, débogueur en cas d'erreur
- [ ] Il désactive la sécurité
- [ ] Il active le mode multi-workers
> À ne jamais utiliser en production. `--dev=xml` seul permet de modifier une vue sans mettre le module à jour.
[doc]: Odoo — Interface en ligne de commande, options de développement | https://www.odoo.com/documentation/18.0/fr/developer/reference/cli.html#developer-features
[niveau]: intermédiaire

### Que signifie la version `17.0.1.2.0` dans un manifeste OCA ?
- [ ] Module version 17, révision 1.2.0 d'Odoo
- [x] Module pour Odoo 17.0, en version 1.2.0
- [ ] Odoo 17, module 1, build 20
- [ ] Rien, c'est libre
> Les deux premiers nombres sont la version d'Odoo, les trois suivants la version du module (majeur.mineur.correctif). Un incrément déclenche les scripts `migrations/<version>/`.
[doc]: OCA — Guidelines, version (EN) | https://github.com/OCA/odoo-community.org/blob/master/website/Contribution/CONTRIBUTING.rst#version
[niveau]: intermédiaire

### Qu'est-ce que le registre (*registry*) d'Odoo ?
- [ ] La liste des utilisateurs connectés
- [x] Pour une base donnée, l'ensemble des modèles assemblés à partir des modules installés
- [ ] Le fichier de configuration
- [ ] Le journal des erreurs
> Chaque base a son registre : deux bases avec des modules différents ont des classes `res.partner` différentes. `env.registry` et `env["res.partner"]` y donnent accès.
[doc]: Odoo — Tutoriel, architecture | https://www.odoo.com/documentation/18.0/fr/developer/tutorials/server_framework_101/01_architecture.html
[niveau]: avancé

### Comment le client web communique-t-il avec le serveur Odoo ?
- [ ] Par des requêtes SQL directes
- [x] Par des appels JSON-RPC sur HTTP vers les méthodes publiques des modèles
- [ ] Par WebSocket uniquement
- [ ] Par fichiers XML
> Le client appelle par exemple `search_read` ou `action_confirm`. Les méthodes privées (préfixées par `_`) ne sont pas appelables ainsi. Des intégrations externes utilisent aussi XML-RPC ou JSON-RPC.
[doc]: Odoo — API externe | https://www.odoo.com/documentation/18.0/fr/developer/reference/external_api.html
[niveau]: intermédiaire

### Quelle commande génère le squelette d'un nouveau module ?
- [ ] `odoo-bin new mon_module`
- [x] `odoo-bin scaffold mon_module ./addons`
- [ ] `odoo-bin init mon_module`
- [ ] `django-admin startapp mon_module`
> `scaffold` crée l'arborescence de base. Dans un dépôt OCA, on part plutôt d'un module existant ou du template du dépôt, puis on ajoute le dossier `readme/`.
[doc]: Odoo — Interface en ligne de commande, scaffold | https://www.odoo.com/documentation/18.0/fr/developer/reference/cli.html#scaffolding
[niveau]: facile

### Comment afficher les noms techniques des champs et les vues dans l'interface web ?
- [ ] Avec `--log-level=debug`
- [x] En activant le mode développeur (`?debug=1` dans l'URL, ou depuis les Paramètres)
- [ ] En installant le module `base_technical`
- [ ] Ce n'est pas possible
> Le mode développeur ajoute un menu technique (modèles, vues, actions, droits) et affiche le nom technique d'un champ au survol de son libellé.
[doc]: Odoo — Mode développeur | https://www.odoo.com/documentation/18.0/fr/applications/general/developer_mode.html
[niveau]: facile
