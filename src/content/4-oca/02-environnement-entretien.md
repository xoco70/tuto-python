---
id: oca-metier
track: oca
order: 2
title: Environnement de travail et préparation de l'entretien
level: Intermédiaire
summary: Le niveau attendu pour ce poste, Git au quotidien, Debian et systemd, Docker et Compose, PostgreSQL (sauvegarde et restauration), mener un projet de bout en bout, et les questions probables de l'entretien et de l'exercice pratique.
---

L'offre ne demande pas seulement du code : Git, l'écosystème Linux (Debian), idéalement Docker, la capacité à **gérer un projet de bout en bout** (« de la définition des besoins jusqu'à la mise en production, avec planning et estimation du temps de travail ») et à **communiquer** sur ses avancées et ses blocages, en présentiel comme à distance. Ce dernier chapitre couvre ces compétences, et la préparation de l'entretien (un ou deux entretiens, avec un exercice pratique possible).

## Quel niveau est attendu ?

On peut déduire la séniorité visée des éléments de l'offre :

| Indice | Ce qu'il indique |
| --- | --- |
| « À partir de 1 an d'expérience » | profil **junior confirmé** accepté |
| 1 310,82 € brut/mois pour **2 jours/semaine** (0,4 ETP) | soit environ **3 280 € brut/mois** en équivalent temps plein, **~39 k€ brut/an** : un salaire de développeur·euse **junior à intermédiaire** à Paris (un senior Python/Odoo y est plutôt au-delà de 50 k€), dans une grille de l'**économie sociale et solidaire** |
| Deux développeurs en place, *peer coding* à l'intégration | on ne te demande pas d'être autonome sur l'architecture dès le premier jour : tu seras **accompagné·e** |
| « Gérer un projet de bout en bout », « autonome dans les échanges » | on attend une vraie **autonomie** sur des sujets bien délimités, et une communication fluide avec les non-développeurs |
| Python et POO « maîtrisés », Odoo/OCA « idéalement » ou « un atout » | le **socle Python solide** est exigé ; Odoo peut s'apprendre sur le poste |

En résumé : un profil **junior+ à intermédiaire (1 à 3 ans)**, solide en Python et en orienté objet, capable de prendre un besoin métier, de le chiffrer et de le livrer, avec une culture du libre. Démontrer en entretien que tu as **déjà compris le modèle d'Odoo** (ORM, héritage, vues, OCA) te place nettement au-dessus du lot.

## Git au quotidien

```bash
git switch -c 17.0-imp-activity-budget        # nouvelle branche
git add -p                                      # ajouter par morceaux (relire ce qu'on commit)
git commit -m "[IMP] cooperative_activity: add budget per activity"
git fetch origin
git rebase origin/17.0                          # rejouer ma branche au-dessus de la cible
git push --force-with-lease                     # après un rebase, sur MA branche uniquement
git log --oneline --graph --decorate -20
git stash / git stash pop                       # mettre de côté un travail en cours
git bisect start / good / bad                   # trouver le commit qui a introduit un bug
git commit --fixup <sha> && git rebase -i --autosquash origin/17.0   # retoucher un commit précis
```

- **merge** conserve l'historique tel quel (commit de fusion) ; **rebase** réécrit ta branche pour un historique linéaire. Règle : on ne réécrit **jamais** une branche partagée ; sur sa propre branche de PR, `--force-with-lease` (qui refuse d'écraser un travail qu'on n'a pas vu) plutôt que `--force`.
- En cas de conflit : `git status`, éditer les fichiers, `git add`, `git rebase --continue` (ou `--abort` pour revenir en arrière).
- Un commit = un changement logique, avec un message qui explique **pourquoi**.

## Debian et le serveur Odoo

```bash
sudo apt update && sudo apt install postgresql python3-venv
sudo systemctl status odoo            # état du service
sudo systemctl restart odoo
journalctl -u odoo -f                 # suivre les journaux du service
tail -f /var/log/odoo/odoo.log        # si Odoo écrit dans un fichier (option logfile)
sudo -u odoo -s                       # devenir l'utilisateur système qui fait tourner Odoo
ls -l /opt/odoo                       # droits : propriétaire, groupe, permissions
df -h ; du -sh /var/lib/odoo/filestore/*   # place disque (le filestore grossit vite)
ss -ltnp | grep 8069                  # qui écoute sur le port 8069 ?
```

- Odoo tourne sous un **utilisateur système dédié** (jamais root), géré par **systemd**.
- Les secrets (mot de passe maître `admin_passwd`, accès base) sont dans `odoo.conf`, lisible seulement par cet utilisateur.
- En production : `list_db = False` et un `dbfilter` pour ne pas exposer le gestionnaire de bases, un `admin_passwd` fort, Nginx en HTTPS devant, `--workers` réglé selon les cœurs et la mémoire.
- On se connecte aux serveurs en **SSH par clé** ; on ne modifie pas la production à la main sans trace (idéalement, tout passe par Git et un déploiement reproductible).

## Docker et Docker Compose

```yaml
# docker-compose.yml : un environnement de dev Odoo + PostgreSQL
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: postgres
      POSTGRES_USER: odoo
      POSTGRES_PASSWORD: odoo
    volumes:
      - db-data:/var/lib/postgresql/data
  odoo:
    image: odoo:17
    depends_on: [db]
    ports: ["8069:8069"]
    environment:
      HOST: db
      USER: odoo
      PASSWORD: odoo
    volumes:
      - ./addons:/mnt/extra-addons        # tes modules (et des dépôts OCA clonés)
      - odoo-data:/var/lib/odoo           # filestore et sessions
    command: ["--dev=all"]
volumes:
  db-data:
  odoo-data:
```

```bash
docker compose up -d
docker compose logs -f odoo
docker compose exec odoo odoo -d dev -u cooperative_activity --stop-after-init --db_host=db --db_user=odoo --db_password=odoo
docker compose down            # arrête ; les volumes nommés sont conservés
```

- Une **image** est un modèle figé, un **conteneur** une instance qui tourne. Tout ce qui est écrit dans le conteneur hors d'un **volume** est perdu à sa recréation : base et filestore doivent être dans des volumes.
- Un `Dockerfile` maison part souvent de l'image officielle (ou d'une image Debian) et ajoute les dépôts OCA et les dépendances Python (`pip install -r requirements.txt`).
- Dans Compose, les services se joignent par leur **nom** (`db`), pas par `localhost`.

## PostgreSQL : l'essentiel

```bash
sudo -u postgres psql                         # console
\l                                            -- lister les bases
\c coop_prod                                  -- se connecter à une base
\dt cooperative*                              -- lister des tables
\d cooperative_activity                       -- structure d'une table

pg_dump -Fc -f coop_prod.dump coop_prod       # sauvegarde au format custom
createdb coop_test && pg_restore -d coop_test coop_prod.dump
```

- **Sauvegarde Odoo = base + filestore**. Le gestionnaire de bases d'Odoo (`/web/database/manager`) produit une archive zip qui contient les deux.
- Pour tester une mise à jour, on **restaure une copie** de la production sur une base de test. Attention : une copie de production contient des **données personnelles** (RGPD) et des crons qui envoient des e-mails ou contactent des services externes. On les **neutralise** (le module OCA `server_environment` et des scripts d'anonymisation aident ; Odoo désactive aussi certains crons quand on duplique une base via le gestionnaire « comme copie »).
- `EXPLAIN ANALYZE` sur une requête lente, un index sur un champ très filtré (`index=True` dans le champ Odoo).

## Mener un projet de bout en bout

Le cycle attendu, sur un exemple : « les accompagnant·es veulent suivre les étapes du parcours de chaque entrepreneur·e ».

1. **Recueillir le besoin** auprès des utilisateurs (pôle Accompagnement) : qui utilise, quand, quelle information, quel problème aujourd'hui (tableur ? oubli ?). Reformuler par écrit.
2. **Chercher l'existant** : fonctionnalité standard d'Odoo (activités, étapes, étiquettes) ? module OCA ? module maison à étendre ?
3. **Spécifier** court : modèles et champs, écrans, droits (qui voit quoi), cas limites, données existantes à reprendre.
4. **Estimer et découper** en livrables testables (modèle + droits, vues, rapport, import des données) ; donner une fourchette et les incertitudes. À 2 jours par semaine, une tâche de « 3 jours » prend **une semaine et demie** de calendrier : annonce les délais en dates.
5. **Développer** sur une branche, avec des **tests** ; revue de code par un collègue.
6. **Recette** sur une copie de la base avec les utilisateurs.
7. **Mise en production** planifiée (sauvegarde avant, `-u` du module, vérification, plan de retour arrière), puis **communication** et documentation (readme du module, mode d'emploi).
8. **Suivi** : retours, corrections.

À temps partiel, la communication compte double : signaler tôt un blocage, laisser un état clair de son travail en fin de journée (ticket à jour, branche poussée), et être joignable sur les canaux de l'équipe (Mattermost, visio) les jours travaillés.

## Préparer l'entretien

### Questions techniques probables

- Différence entre liste et tuple ; mutable et immuable ; `is` et `==` ; le piège de l'argument par défaut mutable.
- Qu'est-ce qu'un décorateur ? En écrire un.
- `@classmethod` et `@staticmethod` ; `@property`.
- Héritage multiple, MRO, rôle de `super()`.
- Générateur ou liste ? Context manager ?
- Dans Odoo : `_inherit` vs `_name` + `_inherit` vs `_inherits` ; champ calculé stocké ou non ; onchange ou compute ; contrainte Python ou SQL ; ACL et règles d'enregistrement ; `sudo()` ; héritage de vue avec xpath ; que fait `-u` ?
- Qu'est-ce que l'OCA ? As-tu déjà utilisé ou lu un module OCA ?
- Comment déboguer une erreur en production ? (journaux, reproduction sur une copie, `pdb`/`breakpoint()`, mode `--dev`).

### L'exercice pratique

Prépare-toi à un exercice du type : « créer un module qui ajoute un modèle lié aux partenaires, avec un champ calculé, une vue liste/formulaire, un menu, des droits d'accès et un test ». Entraîne-toi à le faire **de mémoire** en moins d'une heure, en suivant l'ordre : manifeste → modèle → `__init__` → ACL → vues/action/menu → installation → test. Pense à expliquer ce que tu fais à voix haute : la façon de raisonner compte autant que le résultat.

### Questions à poser

- Quelle version d'Odoo (et d'OCB) ? Prochaine migration prévue ?
- Combien de modules maison, et quelle couverture de tests ? Y a-t-il une CI ?
- Comment se passe une mise en production ? Qui décide des priorités ?
- Hébergement : serveurs Debian internes, Docker ?
- Contribuez-vous aux dépôts OCA ? Les modules maison sont-ils publiés ?
- Comment s'organisent les deux jours par semaine avec le reste du pôle ?

<!-- QUIZ -->

### Le poste est payé 1 310 € brut/mois pour 2 jours par semaine. Quel est l'équivalent temps plein annuel approximatif ?
- [ ] 15,7 k€
- [ ] 26 k€
- [x] 39 k€
- [ ] 65 k€
> 2 jours sur 5 = 0,4 ETP. 1 310 / 0,4 ≈ 3 275 € brut/mois, × 12 ≈ 39 k€ brut/an : une rémunération de profil junior à intermédiaire à Paris, cohérente avec « à partir de 1 an d'expérience ».
[doc]: Service-public.fr — Temps partiel dans le secteur privé | https://www.service-public.fr/particuliers/vosdroits/F32428
[niveau]: facile

### Après un `git rebase` de ta branche de PR, le push est refusé. Que faire ?
- [ ] `git push --force` sur la branche principale
- [x] `git push --force-with-lease` sur ta propre branche de PR
- [ ] Supprimer le dépôt distant
- [ ] `git merge` puis `git push`
> Le rebase réécrit l'historique, d'où le refus. `--force-with-lease` refuse d'écraser des commits distants que tu n'as pas récupérés. On ne réécrit jamais une branche partagée.
[doc]: Git — git push, --force-with-lease | https://git-scm.com/docs/git-push/fr
[niveau]: intermédiaire

### Quelle commande permet de trouver le commit qui a introduit une régression ?
- [ ] `git blame`
- [x] `git bisect`
- [ ] `git reflog`
- [ ] `git cherry-pick`
> `git bisect` fait une recherche dichotomique entre un commit « bon » et un commit « mauvais ». `git blame` indique qui a modifié chaque ligne, ce qui aide aussi, mais ligne par ligne.
[doc]: Git — Livre Pro Git, déboguer avec Git | https://git-scm.com/book/fr/v2/Utilitaires-Git-D%C3%A9boguer-avec-Git
[niveau]: intermédiaire

### Quelle différence entre `git merge` et `git rebase` pour intégrer `origin/17.0` dans ta branche ?
- [ ] Aucune
- [x] `merge` ajoute un commit de fusion et garde l'historique ; `rebase` rejoue tes commits au-dessus de `origin/17.0` pour un historique linéaire (en réécrivant tes commits)
- [ ] `rebase` supprime les commits de `origin/17.0`
- [ ] `merge` réécrit l'historique
> Les dépôts OCA préfèrent un historique propre : on rebase sa branche de PR plutôt que d'y fusionner la branche cible.
[doc]: Git — Livre Pro Git, rebaser | https://git-scm.com/book/fr/v2/Les-branches-avec-Git-Rebaser-Rebasing
[niveau]: facile

### Sur un serveur Debian, comment suivre en direct les journaux d'un service systemd `odoo` ?
- [ ] `cat /etc/odoo`
- [x] `journalctl -u odoo -f`
- [ ] `systemctl logs odoo`
- [ ] `tail /var/lib/odoo`
> `journalctl` lit le journal de systemd ; `-u` filtre par unité, `-f` suit en continu. Si Odoo écrit dans un fichier (`logfile`), `tail -f` sur ce fichier.
[doc]: Debian — Manuel, journalctl (EN) | https://manpages.debian.org/bookworm/systemd/journalctl.1.en.html
[niveau]: facile

### Sous quel utilisateur faire tourner le service Odoo en production ?
- [ ] `root`
- [x] Un utilisateur système dédié sans privilèges (par exemple `odoo`)
- [ ] L'utilisateur `postgres`
- [ ] Ton compte personnel
> Si le processus est compromis, l'attaquant n'obtient que les droits de cet utilisateur. Le fichier `odoo.conf`, qui contient des secrets, ne doit être lisible que par lui.
[doc]: Odoo — Déploiement en production | https://www.odoo.com/documentation/18.0/fr/administration/on_premise/deploy.html
[niveau]: facile

### Quels réglages de `odoo.conf` limitent l'exposition du gestionnaire de bases en production ? (plusieurs réponses)
- [x] `list_db = False`
- [x] Un `admin_passwd` long et aléatoire
- [x] Un `dbfilter` qui restreint les bases servies
- [ ] `workers = 0`
> Le gestionnaire de bases permet de sauvegarder, dupliquer ou supprimer des bases : il ne doit pas être accessible tel quel sur Internet.
[doc]: Odoo — Déploiement, sécurité du gestionnaire de bases | https://www.odoo.com/documentation/18.0/fr/administration/on_premise/deploy.html#database-manager-security
[niveau]: intermédiaire

### Dans un `docker-compose.yml`, comment le conteneur Odoo doit-il joindre le service PostgreSQL nommé `db` ?
- [ ] `localhost:5432`
- [x] Par le nom du service, `db`
- [ ] Par l'adresse IP de la machine hôte uniquement
- [ ] Ce n'est pas possible sans réseau personnalisé
> Compose crée un réseau où chaque service est résolu par son nom. Dans un conteneur, `localhost` désigne le conteneur lui-même.
[doc]: Docker — Networking in Compose (EN) | https://docs.docker.com/compose/how-tos/networking/
[niveau]: facile

### Que devient la base PostgreSQL d'un conteneur recréé si ses données ne sont pas dans un volume ?
- [ ] Elle est conservée dans l'image
- [x] Elle est perdue
- [ ] Elle est sauvegardée automatiquement
- [ ] Elle est copiée sur l'hôte
> Le système de fichiers d'un conteneur est éphémère. Base (`/var/lib/postgresql/data`) et filestore Odoo (`/var/lib/odoo`) doivent être dans des volumes.
[doc]: Docker — Volumes (EN) | https://docs.docker.com/engine/storage/volumes/
[niveau]: facile

### Quelle commande sauvegarde une base PostgreSQL dans un format restaurable avec `pg_restore` ?
- [ ] `pg_dump coop_prod > coop.txt` uniquement
- [x] `pg_dump -Fc -f coop_prod.dump coop_prod`
- [ ] `psql --backup coop_prod`
- [ ] `cp -r /var/lib/postgresql coop_backup`
> Le format custom (`-Fc`) est compressé et permet une restauration sélective avec `pg_restore`. Copier les fichiers d'un serveur PostgreSQL en marche ne donne pas une sauvegarde cohérente.
[doc]: PostgreSQL — pg_dump | https://docs.postgresql.fr/current/app-pgdump.html
[niveau]: intermédiaire

### Tu restaures une copie de la production pour tester une mise à jour. Quelles précautions prendre ? (plusieurs réponses)
- [x] Neutraliser les crons et serveurs de messagerie sortants pour ne pas envoyer d'e-mails aux vrais contacts
- [x] Couper les connexions vers les services externes réels (banque, API)
- [x] Traiter la copie comme des données personnelles (accès restreint, anonymisation si besoin)
- [ ] Rien, c'est une copie
> Une copie de production reste de la production pour le RGPD et pour les tiers : un cron de relance qui part d'une base de test envoie de vrais e-mails.
[doc]: CNIL — Guide RGPD du développeur | https://www.cnil.fr/fr/guide-rgpd-du-developpeur
[niveau]: avancé

### Une tâche est estimée à 3 jours de travail. À 2 jours par semaine, quelle date de livraison annoncer ?
- [ ] Dans 3 jours
- [ ] Dans une semaine
- [x] Dans environ une semaine et demie à deux semaines calendaires, en le précisant clairement
- [ ] On ne donne jamais de date
> À temps partiel, l'effort et le délai calendaire divergent fortement. Annoncer l'effort **et** la date évite les malentendus avec les équipes métier.
[doc]: Coopaname — site officiel | https://www.coopaname.coop/
[niveau]: facile

### Par quoi commencer quand le pôle Accompagnement demande « un outil pour suivre le parcours des entrepreneur·es » ?
- [ ] Créer directement un nouveau modèle Odoo
- [x] Recueillir et reformuler le besoin avec les utilisateurs, puis vérifier si Odoo ou un module OCA couvre déjà le besoin
- [ ] Choisir le framework JavaScript
- [ ] Estimer à 10 jours sans plus d'information
> Comprendre le problème réel (qui, quand, quelle donnée, quel usage actuel) évite de développer la mauvaise solution, et l'existant évite de maintenir du code inutile.
[doc]: OCA — organisation GitHub (EN) | https://github.com/OCA
[niveau]: facile

### Avant une mise en production d'une nouvelle version d'un module, quelles étapes sont indispensables ? (plusieurs réponses)
- [x] Une sauvegarde complète (base + filestore) juste avant
- [x] Une recette sur une copie récente de la production
- [x] Un plan de retour arrière
- [ ] Désactiver les droits d'accès
> La mise à jour d'un module (`-u`) modifie le schéma et peut exécuter des scripts de migration : elle n'est pas toujours réversible sans la sauvegarde.
[doc]: Odoo — Mise à jour d'une instance | https://www.odoo.com/documentation/18.0/fr/administration/upgrade.html
[niveau]: intermédiaire

### En entretien, on te demande la différence entre `_inherit = "res.partner"` et `_inherits = {"res.partner": "partner_id"}`. Quelle réponse est correcte ?
- [ ] Ce sont deux syntaxes équivalentes
- [x] `_inherit` sans `_name` étend le modèle existant (même table) ; `_inherits` crée un nouveau modèle lié à un partenaire par un Many2one, dont il expose les champs (stockés sur le partenaire)
- [ ] `_inherits` étend le modèle existant ; `_inherit` crée un nouveau modèle
- [ ] `_inherits` est déprécié
> C'est une question classique d'entretien Odoo. Ajoute un exemple : `res.users` utilise `_inherits` sur `res.partner`.
[doc]: Odoo — ORM, héritage et extension | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#inheritance-and-extension
[niveau]: intermédiaire

### Comment poser un point d'arrêt dans du code Python (y compris Odoo lancé en console) ?
- [ ] `print("ici")` uniquement
- [x] `breakpoint()` (ou `import pdb; pdb.set_trace()`), qui ouvre le débogueur à cette ligne
- [ ] `debugger;`
- [ ] `odoo.debug()`
> Commandes utiles de pdb : `n` (ligne suivante), `s` (entrer dans l'appel), `c` (continuer), `p expr` (afficher), `l` (contexte). À retirer avant le commit : pylint le signale.
[doc]: Python — Module pdb | https://docs.python.org/fr/3/library/pdb.html
[niveau]: facile

### Quelle attitude est attendue quand tu es bloqué·e sur un sujet, en télétravail et à temps partiel ?
- [ ] Attendre de trouver seul·e, même plusieurs jours
- [x] Signaler tôt le blocage à l'équipe (avec ce que tu as essayé), et laisser un état clair de ton travail en fin de journée
- [ ] Changer de sujet sans prévenir
- [ ] Attendre la réunion mensuelle
> L'offre insiste sur la communication des avancées **et des blocages**. Avec deux jours par semaine, un blocage passé sous silence pendant une semaine coûte cher au projet.
[doc]: Coopaname — site officiel | https://www.coopaname.coop/
[niveau]: facile
