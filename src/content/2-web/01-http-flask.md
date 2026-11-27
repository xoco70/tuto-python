---
id: web-flask
track: web
order: 1
title: HTTP, WSGI et Flask
level: Intermédiaire
summary: Les bases HTTP utiles au quotidien, l'interface WSGI, Flask (routes, requête, réponse, templates Jinja2, blueprints, factory, config, sessions) et le passage en production.
---

L'offre cite Flask, Django ou Odoo : trois frameworks web Python. Bonne nouvelle, ils reposent sur les **mêmes fondations** : HTTP, l'interface **WSGI**, des **routes** qui associent une URL à une fonction, des **templates** qui génèrent du HTML. Odoo est lui-même une application WSGI construite sur **Werkzeug**, la bibliothèque qui sert aussi de socle à Flask. Comprendre Flask, c'est comprendre en petit ce que fait le serveur web d'Odoo.

## HTTP en 5 minutes

Une requête : une **méthode**, un **chemin**, des **en-têtes**, éventuellement un **corps**. Une réponse : un **code de statut**, des en-têtes, un corps.

```http
POST /api/partenaires HTTP/1.1
Host: exemple.coop
Content-Type: application/json

{"nom": "Atelier Bois"}
```

| Méthode | Usage | Sûre | Idempotente |
| --- | --- | --- | --- |
| `GET` | lire | ✅ | ✅ |
| `POST` | créer, déclencher une action | ❌ | ❌ |
| `PUT` | remplacer | ❌ | ✅ |
| `PATCH` | modifier partiellement | ❌ | ❌ (en général) |
| `DELETE` | supprimer | ❌ | ✅ |

Codes à connaître : `200` OK, `201` créé, `204` sans contenu, `301`/`302` redirection, `400` requête invalide, `401` non authentifié, `403` interdit, `404` introuvable, `409` conflit, `422` validation, `500` erreur serveur, `502`/`504` problème derrière le proxy.

HTTP est **sans état** : chaque requête est indépendante. La « session » de l'utilisateur est reconstruite à partir d'un **cookie**.

## WSGI

**WSGI** (PEP 3333) est le contrat entre un **serveur** web Python (Gunicorn, uWSGI, le serveur de dev de Werkzeug) et une **application** (Flask, Django, Odoo). L'application est un simple appelable :

```python
def application(environ, start_response):
    # environ : dict avec la méthode, le chemin, les en-têtes, le corps…
    start_response("200 OK", [("Content-Type", "text/plain; charset=utf-8")])
    return [b"Bonjour"]
```

C'est tout. Un framework n'est qu'une couche qui transforme `environ` en un objet `request` agréable, choisit la bonne fonction selon l'URL (le **routage**), et transforme ce qu'elle renvoie en réponse.

**ASGI** est son équivalent **asynchrone** (FastAPI, Starlette, Django en mode async). Odoo, Flask et Django classique sont en WSGI.

## Flask : une application minimale

```python
from flask import Flask, request, jsonify, abort, url_for, redirect, render_template

app = Flask(__name__)

@app.get("/")
def accueil():
    return "Bonjour"

@app.route("/partenaires/<int:partenaire_id>")
def detail(partenaire_id):                 # converti en int par le routeur
    partenaire = trouver(partenaire_id)
    if partenaire is None:
        abort(404)
    return render_template("partenaire.html", partenaire=partenaire)

@app.post("/api/partenaires")
def creer():
    donnees = request.get_json()           # corps JSON ; request.form pour un formulaire
    if not donnees or "nom" not in donnees:
        return {"erreur": "nom obligatoire"}, 400
    p = enregistrer(donnees)
    return jsonify(id=p.id), 201
```

```bash
flask --app app run --debug
```

- `@app.route(url, methods=["GET", "POST"])`, ou les raccourcis `@app.get`, `@app.post`.
- Une vue peut renvoyer une chaîne (HTML), un **dict** ou une liste (convertis en JSON), un tuple `(corps, statut)` ou `(corps, statut, en-têtes)`, ou un objet `Response`.
- `request.args` (query string), `request.form`, `request.files`, `request.get_json()`, `request.headers`, `request.cookies`.
- `url_for("detail", partenaire_id=3)` construit l'URL à partir du **nom de la fonction** : ne code pas les URL en dur.

### Les contextes

`request`, `session`, `g` et `current_app` sont des objets « globaux » qui pointent vers la requête **en cours** (contextes d'application et de requête, gérés par Flask avec des variables de contexte). C'est pratique, mais en dehors d'une requête (script, tâche planifiée), il faut créer le contexte : `with app.app_context(): ...`.

## Templates Jinja2

```html
{% extends "base.html" %}
{% block contenu %}
  <h1>{{ partenaire.nom }}</h1>
  {% if partenaire.activites %}
    <ul>
    {% for a in partenaire.activites %}
      <li>{{ a.nom }} — {{ a.chiffre_affaires | round(2) }} €</li>
    {% endfor %}
    </ul>
  {% else %}
    <p>Aucune activité.</p>
  {% endif %}
{% endblock %}
```

Flask active l'**échappement automatique** pour les templates `.html` : `{{ texte }}` neutralise `<script>`. `| safe` ou `Markup` désactivent cette protection : seulement pour du contenu de confiance. Odoo utilise un autre moteur, **QWeb** (XML), avec le même principe (`t-esc`/`t-out` échappent).

## Structurer une vraie application

### Application factory et blueprints

```python
# monapp/__init__.py
def create_app(config=None):
    app = Flask(__name__)
    app.config.from_object("monapp.config.Defaut")
    app.config.from_prefixed_env()          # FLASK_SECRET_KEY, FLASK_DATABASE_URL…
    if config:
        app.config.update(config)

    db.init_app(app)                         # extensions initialisées ici
    from .partenaires import bp as partenaires_bp
    app.register_blueprint(partenaires_bp, url_prefix="/partenaires")
    return app
```

- La **factory** évite une application globale : on peut en créer une par test, avec une config différente.
- Un **blueprint** regroupe des routes, templates et fichiers statiques d'une partie de l'application.

### Écosystème

Flask est volontairement minimal. On ajoute : **Flask-SQLAlchemy** (ORM), **Flask-Migrate** (migrations Alembic), **Flask-WTF** (formulaires + jeton CSRF), **Flask-Login** (authentification).

## Sessions et sécurité

- La `session` de Flask est stockée **dans un cookie signé** avec `SECRET_KEY` : l'utilisateur ne peut pas la modifier, mais **peut la lire** (elle n'est pas chiffrée). N'y mets pas de secret.
- `SECRET_KEY` longue, aléatoire, hors du dépôt Git (variable d'environnement).
- Protège les formulaires contre le **CSRF** (Flask-WTF), échappe les sorties, utilise des requêtes SQL paramétrées.
- Le **mode debug** affiche un débogueur interactif qui permet d'**exécuter du code Python** depuis le navigateur : jamais en production.

## En production

Le serveur `flask run` est un serveur de **développement**. En production :

```bash
gunicorn -w 4 -b 127.0.0.1:8000 "monapp:create_app()"
```

derrière un **reverse proxy** (Nginx, Caddy) qui gère HTTPS, les fichiers statiques et la mise en mémoire tampon. C'est la même architecture que pour Odoo : Odoo écoute sur le port 8069 (et 8072 pour le *longpolling*/websocket en mode multi-workers), Nginx devant.

## Les contrôleurs Odoo, cousins de Flask

```python
from odoo import http
from odoo.http import request

class Annuaire(http.Controller):
    @http.route("/annuaire", type="http", auth="public", website=True)
    def annuaire(self, **kw):
        partenaires = request.env["res.partner"].search([("is_company", "=", True)])
        return request.render("mon_module.annuaire", {"partenaires": partenaires})
```

Même idée : un décorateur de route, une fonction, un objet `request`. Différences : `auth` (`user`, `public`, `none`) gère l'authentification, et `request.env` donne accès à l'ORM avec les droits de l'utilisateur.

<!-- QUIZ -->

### Quel code HTTP renvoyer après la création réussie d'une ressource via `POST` ?
- [ ] `200`
- [x] `201`
- [ ] `204`
- [ ] `302`
> `201 Created`, idéalement avec un en-tête `Location` vers la nouvelle ressource ou son identifiant dans le corps.
[doc]: MDN — 201 Created | https://developer.mozilla.org/fr/docs/Web/HTTP/Status/201
[niveau]: facile

### Quelle est la différence entre `401` et `403` ?
- [ ] Aucune
- [x] `401` : non authentifié (on ne sait pas qui tu es) ; `403` : authentifié mais pas autorisé
- [ ] `401` : ressource introuvable ; `403` : erreur serveur
- [ ] `403` : non authentifié ; `401` : non autorisé
> Le nom officiel de `401` (« Unauthorized ») prête à confusion : il signifie en réalité « authentification requise ».
[doc]: MDN — 403 Forbidden | https://developer.mozilla.org/fr/docs/Web/HTTP/Status/403
[niveau]: facile

### Quelles méthodes HTTP sont idempotentes ? (plusieurs réponses)
- [x] `GET`
- [x] `PUT`
- [x] `DELETE`
- [ ] `POST`
> Idempotent : répéter la requête laisse le serveur dans le même état. Deux `POST` identiques créent en général deux ressources.
[doc]: MDN — Idempotent | https://developer.mozilla.org/fr/docs/Glossary/Idempotent
[niveau]: intermédiaire

### Qu'est-ce que WSGI ?
- [ ] Un serveur web écrit en C
- [x] L'interface standard entre un serveur web Python et une application : un appelable `application(environ, start_response)`
- [ ] Un moteur de templates
- [ ] Un ORM
> Grâce à WSGI, on peut servir Flask, Django ou Odoo avec n'importe quel serveur compatible (Gunicorn, uWSGI…).
[doc]: PEP 3333 — Python Web Server Gateway Interface (EN) | https://peps.python.org/pep-3333/
[niveau]: facile

### Sur quelle bibliothèque reposent à la fois Flask et le serveur HTTP d'Odoo ?
- [ ] Django
- [x] Werkzeug
- [ ] FastAPI
- [ ] Tornado
> Werkzeug fournit les objets requête/réponse, le routage et le serveur de développement. Flask y ajoute Jinja2 et une API de haut niveau ; Odoo l'utilise dans `odoo.http`.
[doc]: Werkzeug — documentation (EN) | https://werkzeug.palletsprojects.com/en/stable/
[niveau]: intermédiaire

### Dans Flask, comment lire le paramètre `?page=2` d'une URL ?
- [ ] `request.form["page"]`
- [x] `request.args.get("page")`
- [ ] `request.get_json()["page"]`
- [ ] `request.params.page`
> `request.args` contient la query string, `request.form` les données d'un formulaire envoyé en `POST`, `request.get_json()` un corps JSON. `request.args.get("page", 1, type=int)` convertit et donne une valeur par défaut.
[doc]: Flask — Quickstart, the request object (EN) | https://flask.palletsprojects.com/en/stable/quickstart/#the-request-object
[niveau]: facile

### Que renvoie au client cette vue Flask ?
```python
@app.post("/api/x")
def creer():
    return {"id": 3}, 201
```
- [ ] Une erreur : une vue doit renvoyer une chaîne
- [x] Une réponse JSON `{"id": 3}` avec le statut 201
- [ ] Le texte `({'id': 3}, 201)`
- [ ] Une redirection
> Flask convertit un dict (ou une liste) en JSON, et un tuple `(corps, statut)` fixe le code de réponse.
[doc]: Flask — Quickstart, about responses (EN) | https://flask.palletsprojects.com/en/stable/quickstart/#about-responses
[niveau]: facile

### Pourquoi utiliser `url_for("detail", partenaire_id=3)` plutôt que `"/partenaires/3"` ?
- [ ] C'est plus rapide
- [x] L'URL est construite à partir du nom de la vue : changer le chemin de la route ne casse pas les liens, et les préfixes de blueprint sont gérés
- [ ] Parce que les chaînes sont interdites dans les templates
- [ ] Pour chiffrer l'URL
> `url_for` gère aussi l'échappement des paramètres et le préfixe d'application (si elle est servie sous un sous-chemin).
[doc]: Flask — Quickstart, URL building (EN) | https://flask.palletsprojects.com/en/stable/quickstart/#url-building
[niveau]: intermédiaire

### Que contient le cookie de session par défaut de Flask ?
- [ ] Un simple identifiant, les données sont sur le serveur
- [x] Les données de session elles-mêmes, signées avec `SECRET_KEY` : non modifiables mais lisibles par l'utilisateur
- [ ] Les données chiffrées avec AES
- [ ] Le mot de passe de l'utilisateur
> La signature empêche la falsification, pas la lecture. Pour des sessions côté serveur : Flask-Session. Odoo, lui, stocke ses sessions côté serveur et ne met qu'un identifiant dans le cookie.
[doc]: Flask — Quickstart, sessions (EN) | https://flask.palletsprojects.com/en/stable/quickstart/#sessions
[niveau]: intermédiaire

### Pourquoi ne faut-il jamais activer le mode debug de Flask en production ?
- [ ] Parce qu'il ralentit les templates
- [x] Parce que le débogueur interactif de Werkzeug permet d'exécuter du code Python arbitraire sur le serveur depuis la page d'erreur
- [ ] Parce qu'il désactive HTTPS
- [ ] Parce qu'il vide la base de données
> Même protégé par un PIN, c'est une porte d'entrée critique. En production : `debug=False` et un vrai serveur WSGI.
[doc]: Flask — Debugging application errors (EN) | https://flask.palletsprojects.com/en/stable/debugging/
[niveau]: facile

### À quoi sert le motif « application factory » (`create_app()`) ?
- [ ] À générer automatiquement les routes
- [x] À créer l'application à la demande, avec une configuration donnée : plusieurs instances possibles (tests, environnements), pas d'objet global importé partout
- [ ] À accélérer le démarrage
- [ ] À remplacer les blueprints
> Les extensions sont alors initialisées avec `ext.init_app(app)`. Gunicorn sait appeler la factory : `gunicorn "monapp:create_app()"`.
[doc]: Flask — Application factories (EN) | https://flask.palletsprojects.com/en/stable/patterns/appfactories/
[niveau]: intermédiaire

### À quoi sert un blueprint Flask ?
- [ ] À dessiner le schéma de la base
- [x] À regrouper un ensemble de routes, templates et fichiers statiques, puis à l'enregistrer sur l'application (avec un préfixe d'URL)
- [ ] À déployer l'application
- [ ] À définir les modèles
> C'est l'unité de découpage d'une application Flask, un peu comme une « app » Django ou (de loin) un module Odoo.
[doc]: Flask — Modular applications with blueprints (EN) | https://flask.palletsprojects.com/en/stable/blueprints/
[niveau]: facile

### Dans un template Jinja2 rendu par Flask, que produit `{{ commentaire }}` si `commentaire = "<script>alert(1)</script>"` ?
- [ ] Le script s'exécute
- [x] Le texte est échappé (`&lt;script&gt;…`) et s'affiche littéralement
- [ ] Une erreur de template
- [ ] Rien n'est affiché
> L'auto-échappement est actif pour les templates `.html`. Le filtre `| safe` le désactive : à réserver à du HTML de confiance ou assaini.
[doc]: Flask — Templates, controlling autoescaping (EN) | https://flask.palletsprojects.com/en/stable/templating/#controlling-autoescaping
[niveau]: facile

### Pourquoi `request` est-il utilisable comme une variable globale dans une vue Flask, alors que le serveur traite plusieurs requêtes ?
- [ ] Parce que Flask ne traite qu'une requête à la fois
- [x] Parce que c'est un proxy vers la requête du contexte courant, propre à chaque thread ou tâche
- [ ] Parce que Flask copie `request` dans chaque fonction
- [ ] Ce n'est pas possible, il faut le passer en paramètre
> Flask gère des contextes d'application et de requête. Hors d'une requête (script, tâche planifiée), il faut pousser un contexte : `with app.app_context():`.
[doc]: Flask — The request context (EN) | https://flask.palletsprojects.com/en/stable/reqcontext/
[niveau]: avancé

### Comment servir une application Flask en production ?
- [ ] `flask run --host=0.0.0.0`
- [x] Avec un serveur WSGI (Gunicorn, uWSGI…) derrière un reverse proxy (Nginx, Caddy) qui gère HTTPS et les fichiers statiques
- [ ] `python app.py` avec `debug=True`
- [ ] En ouvrant le port 5000 sur Internet
> Le serveur de développement n'est conçu ni pour la charge ni pour la sécurité. Odoo suit le même schéma : processus Odoo sur 8069, Nginx devant.
[doc]: Flask — Deploying to production (EN) | https://flask.palletsprojects.com/en/stable/deploying/
[niveau]: intermédiaire

### Quelle extension ajoute la protection CSRF aux formulaires Flask ?
- [ ] Flask-Login
- [x] Flask-WTF
- [ ] Flask-Migrate
- [ ] Flask-SQLAlchemy
> Flask-WTF ajoute un jeton caché aux formulaires et le vérifie à la soumission. Django et Odoo intègrent une protection CSRF équivalente nativement.
[doc]: Flask-WTF — CSRF protection (EN) | https://flask-wtf.readthedocs.io/en/latest/csrf.html
[niveau]: intermédiaire

### Dans un contrôleur Odoo, que signifie `auth="public"` dans `@http.route(...)` ?
- [ ] La route est désactivée
- [x] La route est accessible sans connexion, avec l'utilisateur « public » ; un utilisateur connecté y garde son identité
- [ ] Seuls les administrateurs y accèdent
- [ ] La route ne peut pas accéder à la base
> `auth="user"` exige une session connectée, `auth="none"` n'ouvre même pas d'environnement de base (pour des routes techniques). Les droits d'accès s'appliquent ensuite via `request.env`.
[doc]: Odoo — Contrôleurs web | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/http.html
[niveau]: intermédiaire
