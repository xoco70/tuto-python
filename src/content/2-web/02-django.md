---
id: web-django
track: web
order: 2
title: Django et les ORM
level: Intermédiaire
summary: Projet et apps, MVT, urls et vues, modèles et ORM (QuerySet, filtres, relations, N+1), migrations, admin, formulaires, sécurité intégrée, et la comparaison avec l'ORM d'Odoo.
---

Django est le framework web Python « batteries incluses » : ORM, migrations, administration, formulaires, authentification, protection CSRF, tout est fourni. Même si le poste est centré sur Odoo, connaître Django est utile pour deux raisons : c'est une expérience que l'offre cite explicitement, et c'est le meilleur point de comparaison pour comprendre **ce que fait un ORM** et ce qu'Odoo fait différemment.

## Projet, apps et MVT

```bash
python -m venv .venv && source .venv/bin/activate
pip install django
django-admin startproject config .
python manage.py startapp annuaire
python manage.py runserver
```

- Un **projet** = la configuration (`settings.py`, `urls.py` racine, `wsgi.py`/`asgi.py`).
- Une **app** = un composant réutilisable (modèles, vues, templates), déclaré dans `INSTALLED_APPS`. C'est l'équivalent le plus proche d'un **module Odoo**.
- Django suit le motif **MVT** : *Model* (données), *View* (logique, ce qu'on appelle contrôleur ailleurs), *Template* (présentation).

Versions : **Django 5.2** est la version LTS (avril 2025, supportée jusqu'en 2028) ; **Django 6.0** (décembre 2025) exige Python 3.12+ et apporte notamment un framework de tâches de fond, les *template partials* et un support intégré de la Content Security Policy.

## URLs et vues

```python
# annuaire/urls.py
from django.urls import path
from . import views

app_name = "annuaire"
urlpatterns = [
    path("", views.liste, name="liste"),
    path("<int:pk>/", views.DetailPartenaire.as_view(), name="detail"),
]

# annuaire/views.py
from django.shortcuts import render, get_object_or_404
from django.views.generic import DetailView
from django.contrib.auth.decorators import login_required

@login_required
def liste(request):
    partenaires = Partenaire.objects.filter(actif=True).order_by("nom")
    return render(request, "annuaire/liste.html", {"partenaires": partenaires})

class DetailPartenaire(DetailView):      # vue générique basée sur une classe
    model = Partenaire
```

Vues **fonctions** (FBV) ou **classes** (CBV, génériques : `ListView`, `DetailView`, `CreateView`…). Les CBV s'étendent par **héritage et mixins** (`LoginRequiredMixin` en premier dans la liste des parents : MRO !).

## Modèles et ORM

```python
from django.db import models

class Activite(models.Model):
    nom = models.CharField(max_length=100)

class Partenaire(models.Model):
    nom = models.CharField(max_length=200)
    siret = models.CharField(max_length=14, unique=True, blank=True)
    actif = models.BooleanField(default=True)
    activite = models.ForeignKey(Activite, on_delete=models.PROTECT, related_name="partenaires")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["nom"]

    def __str__(self):
        return self.nom
```

### QuerySets

```python
Partenaire.objects.all()
Partenaire.objects.filter(actif=True, nom__icontains="bois")   # WHERE ... AND nom ILIKE '%bois%'
Partenaire.objects.exclude(siret="")
Partenaire.objects.get(pk=3)              # 1 objet ; DoesNotExist ou MultipleObjectsReturned sinon
Partenaire.objects.filter(activite__nom="Menuiserie")          # jointure via __
Partenaire.objects.filter(Q(actif=False) | Q(siret=""))        # OU logique
Ligne.objects.update(montant=F("montant") * 2)                 # calcul côté SQL
Partenaire.objects.values("activite__nom").annotate(n=Count("id"))
```

Un QuerySet est **paresseux** : aucune requête SQL n'est envoyée tant qu'on n'itère pas dessus, qu'on ne le découpe pas avec un pas, qu'on n'appelle pas `len()`, `list()`, `bool()`…

### Le problème N+1

```python
for p in Partenaire.objects.all():        # 1 requête
    print(p.activite.nom)                 # + 1 requête PAR partenaire !

for p in Partenaire.objects.select_related("activite"):   # 1 seule requête avec JOIN
    print(p.activite.nom)
```

- `select_related` : jointure SQL, pour les relations **vers un seul objet** (ForeignKey, OneToOne).
- `prefetch_related` : une requête supplémentaire par relation, pour les relations **multiples** (ManyToMany, relation inverse).

L'ORM d'Odoo résout ce problème autrement, par le **prefetching automatique** des recordsets (voir le parcours Odoo).

## Migrations

```bash
python manage.py makemigrations     # compare les modèles aux migrations existantes, génère un fichier
python manage.py migrate            # applique les migrations en base
python manage.py showmigrations
```

Les migrations sont des fichiers Python **versionnés dans Git**. Une migration de données s'écrit avec `RunPython`.

Différence majeure avec Odoo : Odoo n'a **pas** de fichiers de migration de schéma. À la mise à jour d'un module (`-u mon_module`), l'ORM compare les modèles Python à la base et ajoute les colonnes/tables manquantes. Les transformations de données passent par des **scripts de migration** (`migrations/<version>/pre-*.py`, `post-*.py`) et, entre versions majeures d'Odoo, par **OpenUpgrade** (projet OCA).

## Admin

```python
from django.contrib import admin

@admin.register(Partenaire)
class PartenaireAdmin(admin.ModelAdmin):
    list_display = ["nom", "activite", "actif"]
    list_filter = ["actif", "activite"]
    search_fields = ["nom", "siret"]
```

L'admin Django génère une interface CRUD à partir des modèles. Odoo pousse l'idée beaucoup plus loin : **toute** son interface est générée à partir de vues XML déclaratives liées aux modèles.

## Formulaires et validation

```python
from django import forms

class PartenaireForm(forms.ModelForm):
    class Meta:
        model = Partenaire
        fields = ["nom", "siret", "activite"]

    def clean_siret(self):
        siret = self.cleaned_data["siret"]
        if siret and len(siret) != 14:
            raise forms.ValidationError("Un SIRET fait 14 chiffres.")
        return siret
```

Dans la vue : `form = PartenaireForm(request.POST or None)` puis `if form.is_valid(): form.save()`.

## Sécurité intégrée

- **CSRF** : middleware activé par défaut, `{% csrf_token %}` dans chaque formulaire POST.
- **XSS** : les templates échappent automatiquement.
- **Injection SQL** : l'ORM paramètre les requêtes ; en SQL brut, toujours `cursor.execute(sql, [param])`, jamais de f-string.
- **Mots de passe** : hachés (PBKDF2 par défaut, Argon2 possible).
- `DEBUG = False`, `SECRET_KEY` et `ALLOWED_HOSTS` corrects en production ; `python manage.py check --deploy` liste les réglages à durcir.

## Autres briques

Middleware (chaîne de traitement autour de chaque requête), signaux (`post_save`…), `manage.py shell`, commandes personnalisées, tests (`django.test.TestCase`, chaque test dans une transaction annulée, comme `TransactionCase` d'Odoo), **Django REST Framework** pour les API.

## Django ORM vs Odoo ORM

| | Django | Odoo |
| --- | --- | --- |
| Modèle | `class Partenaire(models.Model)` | `class Partner(models.Model): _name = "res.partner"` |
| Accès | `Partenaire.objects.filter(...)` | `self.env["res.partner"].search(domaine)` |
| Résultat | QuerySet paresseux d'**instances** | **recordset** (ensemble d'enregistrements, même classe pour 0, 1 ou n) |
| Filtres | `nom__icontains="x"`, `Q()` | domaines : `[("name", "ilike", "x")]`, `"|"` préfixé |
| Schéma | fichiers de migration | synchronisé à la mise à jour du module |
| Extension | héritage Python classique | `_inherit` : on **modifie** un modèle existant en place |
| Droits | permissions + code dans les vues | ACL + règles d'enregistrement appliquées par l'ORM |

<!-- QUIZ -->

### Que signifie MVT dans Django ?
- [ ] Model, Validation, Transaction
- [x] Model, View, Template
- [ ] Module, Vue, Table
- [ ] Middleware, View, Test
> Le *Model* décrit les données, la *View* contient la logique (le « contrôleur » d'autres frameworks), le *Template* la présentation.
[doc]: Django — FAQ, Django est-il un framework MVC ? | https://docs.djangoproject.com/fr/5.2/faq/general/#django-appears-to-be-a-mvc-framework-but-you-call-the-controller-the-view-and-the-view-the-template-how-come-you-don-t-use-the-standard-names
[niveau]: facile

### Quelle est la différence entre un projet et une app Django ?
- [ ] Aucune
- [x] Le projet porte la configuration globale ; une app est un composant (modèles, vues, templates) déclaré dans `INSTALLED_APPS`
- [ ] Une app est un projet en production
- [ ] Un projet ne contient qu'une app
> Un projet contient plusieurs apps, et une app peut être réutilisée dans plusieurs projets. C'est l'équivalent le plus proche d'un module Odoo.
[doc]: Django — Tutoriel, partie 1 | https://docs.djangoproject.com/fr/5.2/intro/tutorial01/#creating-the-polls-app
[niveau]: facile

### Quelle commande génère les fichiers de migration après la modification d'un modèle ?
- [ ] `python manage.py migrate`
- [x] `python manage.py makemigrations`
- [ ] `python manage.py syncdb`
- [ ] `python manage.py update`
> `makemigrations` écrit la migration (à versionner dans Git), `migrate` l'applique en base.
[doc]: Django — Migrations | https://docs.djangoproject.com/fr/5.2/topics/migrations/
[niveau]: facile

### Que fait `Partenaire.objects.get(nom="Coop")` s'il y a deux partenaires de ce nom ?
- [ ] Il renvoie le premier
- [ ] Il renvoie une liste
- [x] Il lève `MultipleObjectsReturned`
- [ ] Il renvoie `None`
> `get()` attend exactement un résultat : `DoesNotExist` si aucun, `MultipleObjectsReturned` si plusieurs. Pour « le premier ou rien » : `.filter(...).first()`.
[doc]: Django — Référence QuerySet, get() | https://docs.djangoproject.com/fr/5.2/ref/models/querysets/#get
[niveau]: facile

### Combien de requêtes SQL ce code exécute-t-il pour 100 partenaires ?
```python
for p in Partenaire.objects.all():
    print(p.activite.nom)
```
- [ ] 1
- [ ] 2
- [x] 101
- [ ] 100
> Une requête pour la liste, puis une par accès à `p.activite` : c'est le problème **N+1**. `select_related("activite")` ramène tout en une seule requête avec jointure.
[doc]: Django — Référence QuerySet, select_related() | https://docs.djangoproject.com/fr/5.2/ref/models/querysets/#select-related

### Quand utiliser `prefetch_related` plutôt que `select_related` ?
- [ ] Pour une ForeignKey
- [x] Pour les relations multiples (ManyToMany, relations inverses), qu'une jointure SQL dupliquerait
- [ ] Pour filtrer
- [ ] Jamais, `select_related` couvre tout
> `select_related` fait un JOIN (relations vers un seul objet) ; `prefetch_related` fait une requête séparée par relation et assemble les résultats en Python.
[doc]: Django — Référence QuerySet, prefetch_related() | https://docs.djangoproject.com/fr/5.2/ref/models/querysets/#prefetch-related
[niveau]: intermédiaire

### Quand ce QuerySet envoie-t-il une requête à la base ?
```python
qs = Partenaire.objects.filter(actif=True).order_by("nom")
```
- [x] Seulement quand on l'évalue : itération, `list(qs)`, `len(qs)`, `bool(qs)`…
- [ ] Immédiatement à la ligne d'affectation
- [ ] À chaque appel de méthode (`filter`, puis `order_by`)
- [ ] À la fin de la requête HTTP
> Les QuerySets sont paresseux et chaînables. Une fois évalué, le résultat est mis en cache dans le QuerySet.
[doc]: Django — Les QuerySets sont paresseux | https://docs.djangoproject.com/fr/5.2/topics/db/queries/#querysets-are-lazy

### À quoi sert l'objet `Q` dans un filtre Django ?
- [ ] À faire des requêtes asynchrones
- [x] À combiner des conditions avec OU (`|`), ET (`&`) et NON (`~`)
- [ ] À ordonner les résultats
- [ ] À compter les résultats
> Les arguments nommés de `filter()` sont combinés en ET. Pour un OU : `filter(Q(actif=False) | Q(siret=""))`. L'équivalent Odoo est l'opérateur `"|"` dans un domaine.
[doc]: Django — Recherches complexes avec Q | https://docs.djangoproject.com/fr/5.2/topics/db/queries/#complex-lookups-with-q-objects
[niveau]: intermédiaire

### Pourquoi écrire `update(montant=F("montant") * 2)` plutôt que charger les objets et les modifier en Python ?
- [ ] C'est la même chose
- [x] Le calcul est fait en une requête SQL par la base, sans charger les objets et sans risque de perdre une modification concurrente
- [ ] `F` chiffre la valeur
- [ ] Pour déclencher les signaux `post_save`
> Lire puis écrire en Python crée une condition de course (deux processus lisent la même valeur). Attention : `update()` ne déclenche ni `save()` ni les signaux.
[doc]: Django — Expressions F() | https://docs.djangoproject.com/fr/5.2/ref/models/expressions/#f-expressions
[niveau]: avancé

### Dans `models.ForeignKey(Activite, on_delete=models.PROTECT)`, que fait `PROTECT` ?
- [ ] Il chiffre la clé
- [x] Il empêche de supprimer une activité tant que des partenaires la référencent (`ProtectedError`)
- [ ] Il supprime les partenaires liés
- [ ] Il met la clé à `NULL`
> `CASCADE` supprime les objets liés, `SET_NULL` met la clé à `NULL`. Odoo a le même concept sur ses `Many2one` : `ondelete="restrict"`, `"cascade"` ou `"set null"`.
[doc]: Django — Référence des champs, ForeignKey.on_delete | https://docs.djangoproject.com/fr/5.2/ref/models/fields/#django.db.models.ForeignKey.on_delete
[niveau]: intermédiaire

### Quelle protection Django impose-t-il par défaut sur les formulaires POST ?
- [ ] Un captcha
- [x] Un jeton CSRF (`{% csrf_token %}`) vérifié par le middleware
- [ ] Une authentification à deux facteurs
- [ ] Le chiffrement du formulaire
> Sans jeton valide, la requête est rejetée en 403. Cela empêche un site tiers de soumettre un formulaire au nom de l'utilisateur connecté.
[doc]: Django — Protection CSRF | https://docs.djangoproject.com/fr/5.2/ref/csrf/
[niveau]: facile

### Quelle écriture SQL brute est sûre ?
- [ ] `cursor.execute(f"SELECT * FROM partenaire WHERE nom = '{nom}'")`
- [x] `cursor.execute("SELECT * FROM partenaire WHERE nom = %s", [nom])`
- [ ] `cursor.execute("SELECT * FROM partenaire WHERE nom = '%s'" % nom)`
- [ ] `cursor.execute("SELECT * FROM partenaire WHERE nom = " + nom)`
> Seule la version paramétrée laisse le pilote échapper la valeur. Même règle dans Odoo avec `self.env.cr.execute(query, params)` (ou l'objet `SQL` des versions récentes).
[doc]: Django — Exécution de requêtes SQL brutes | https://docs.djangoproject.com/fr/5.2/topics/db/sql/#passing-parameters-into-raw
[niveau]: facile

### Avec une vue basée sur une classe, pourquoi écrit-on `class MaVue(LoginRequiredMixin, DetailView)` et pas l'inverse ?
- [ ] Par convention seulement
- [x] Pour que `LoginRequiredMixin.dispatch` passe avant celui de `DetailView` dans le MRO et bloque l'accès avant le traitement
- [ ] Parce que `DetailView` doit être en dernier pour être instanciée
- [ ] L'ordre n'a pas d'importance
> Les mixins se placent à gauche. Dans l'autre ordre, `DetailView.dispatch` serait trouvé en premier et la vérification ne s'exécuterait pas.
[doc]: Django — Mixin LoginRequiredMixin | https://docs.djangoproject.com/fr/5.2/topics/auth/default/#the-loginrequiredmixin-mixin
[niveau]: avancé

### Comment Odoo fait-il évoluer le schéma de la base quand on ajoute un champ à un modèle ?
- [ ] Avec des fichiers de migration générés comme `makemigrations`
- [x] À la mise à jour du module (`-u mon_module`), l'ORM compare les modèles à la base et ajoute colonnes et tables manquantes
- [ ] Il faut écrire le `ALTER TABLE` à la main
- [ ] Il recrée la base
> Les transformations de données (renommer un champ, convertir des valeurs) se font dans des scripts `migrations/<version>/pre-*.py` / `post-*.py` du module, et entre versions majeures avec OpenUpgrade.
[doc]: Odoo — Mise à jour des modules et scripts de migration | https://www.odoo.com/documentation/18.0/fr/developer/reference/upgrades/upgrade_scripts.html
[niveau]: intermédiaire

### Quelle est la version LTS actuelle de Django (supportée jusqu'en 2028) ?
- [ ] 4.2
- [x] 5.2
- [ ] 6.0
- [ ] 3.2
> Django publie une LTS tous les deux ans environ (3.2, 4.2, 5.2). 6.0 (décembre 2025) est une version normale qui demande Python 3.12 minimum.
[doc]: Django — Téléchargement, versions supportées (EN) | https://www.djangoproject.com/download/#supported-versions
[niveau]: intermédiaire

### Quel est l'équivalent Odoo de `Partenaire.objects.filter(nom__icontains="bois", actif=True)` ?
- [ ] `self.env["res.partner"].filter(name="bois")`
- [x] `self.env["res.partner"].search([("name", "ilike", "bois"), ("active", "=", True)])`
- [ ] `ResPartner.objects.search("bois")`
- [ ] `self.env.cr.execute("SELECT ...")`
> Odoo exprime les filtres sous forme de **domaines** : une liste de triplets `(champ, opérateur, valeur)`, combinés en ET par défaut. Les enregistrements archivés (`active=False`) sont d'ailleurs exclus automatiquement.
[doc]: Odoo — ORM, domaines de recherche | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#search-domains
[niveau]: intermédiaire

### Que vérifie `python manage.py check --deploy` ?
- [ ] Que les tests passent
- [x] Les réglages de sécurité à durcir pour la production (DEBUG, cookies sécurisés, HSTS, SECRET_KEY…)
- [ ] Que les migrations sont appliquées
- [ ] Que le serveur est en ligne
> C'est une liste de contrôle automatique à lancer avec les réglages de production.
[doc]: Django — Liste de contrôle pour le déploiement | https://docs.djangoproject.com/fr/5.2/howto/deployment/checklist/
[niveau]: facile
