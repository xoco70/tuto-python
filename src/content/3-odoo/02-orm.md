---
id: odoo-orm
track: odoo
order: 2
title: L'ORM : modèles, champs et recordsets
level: Intermédiaire
summary: Déclarer un modèle et ses champs, champs relationnels, recordsets (singleton, mapped, filtered), CRUD, domaines de recherche, Command pour les x2many, l'environnement (sudo, with_context), cache et prefetch.
---

L'ORM est **le** cœur d'Odoo. Toute la logique métier passe par lui : il traduit tes classes en tables, applique les droits d'accès, gère le cache et le recalcul des champs. Son objet central, le **recordset**, est déroutant au début : `self` n'est pas « un enregistrement », c'est **un ensemble** d'enregistrements, potentiellement vide ou multiple.

## Déclarer un modèle

```python
from odoo import api, fields, models

class CooperativeActivity(models.Model):
    _name = "cooperative.activity"            # nom technique → table cooperative_activity
    _description = "Activité d'un·e entrepreneur·e"
    _order = "date_start desc, name"
    _inherit = ["mail.thread", "mail.activity.mixin"]   # historique + activités (chatter)

    name = fields.Char("Nom", required=True, tracking=True)
    code = fields.Char(copy=False, index=True)
    active = fields.Boolean(default=True)       # champ spécial : archivage
    state = fields.Selection(
        [("draft", "Brouillon"), ("running", "En cours"), ("closed", "Clôturée")],
        default="draft",
        required=True,
    )
    date_start = fields.Date(default=fields.Date.context_today)
    description = fields.Html()
    company_id = fields.Many2one("res.company", default=lambda self: self.env.company, required=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    budget = fields.Monetary(currency_field="currency_id")

    entrepreneur_id = fields.Many2one("res.partner", string="Entrepreneur·e", ondelete="restrict")
    line_ids = fields.One2many("cooperative.activity.line", "activity_id", string="Lignes")
    tag_ids = fields.Many2many("cooperative.activity.tag", string="Étiquettes")
```

- Trois types de modèles : `models.Model` (persistant), `models.TransientModel` (assistants, données nettoyées régulièrement), `models.AbstractModel` (pas de table, sert de base ou de mixin).
- Champs automatiques : `id`, `create_date`, `create_uid`, `write_date`, `write_uid`, `display_name`.
- `_rec_name` (par défaut `name`) donne le libellé affiché d'un enregistrement.
- Le champ `active` est spécial : les enregistrements `active=False` sont **archivés**, exclus par défaut des recherches.

### Les champs simples

`Char`, `Text`, `Html`, `Integer`, `Float` (avec `digits=`), `Monetary` (avec `currency_field`), `Boolean`, `Date`, `Datetime` (toujours stockée en **UTC**), `Selection`, `Binary`/`Image`.

Attributs communs : `string`, `required`, `readonly`, `default` (valeur ou **callable** : `default=lambda self: self.env.user`), `help`, `index`, `copy` (copié par `copy()` ? `True` par défaut sauf pour les `One2many`), `groups` (visible uniquement par ces groupes), `tracking` (avec `mail.thread`).

### Les champs relationnels

| Champ | Sens | Stockage |
| --- | --- | --- |
| `Many2one("res.partner")` | plusieurs activités → un partenaire | colonne `entrepreneur_id` (clé étrangère) |
| `One2many("cooperative.activity.line", "activity_id")` | une activité → plusieurs lignes | **aucun** : c'est l'inverse d'un Many2one existant sur le modèle cible |
| `Many2many("cooperative.activity.tag")` | plusieurs ↔ plusieurs | table de relation |

`ondelete` sur un Many2one : `"set null"` (par défaut), `"restrict"` (interdit la suppression de la cible), `"cascade"` (supprime aussi).

## Les recordsets

```python
partenaires = self.env["res.partner"].search([("is_company", "=", True)])
len(partenaires)          # nombre d'enregistrements
bool(partenaires)         # False si vide
for p in partenaires:     # chaque p est un recordset d'UN enregistrement
    print(p.name)
partenaires.ids           # liste des id
```

**Une méthode de modèle reçoit toujours un recordset dans `self`**, qui peut contenir 0, 1 ou n enregistrements. D'où la règle d'or : **boucler sur `self`**.

```python
def action_close(self):
    for activity in self:
        activity.state = "closed"
    # ou, pour une même valeur : self.write({"state": "closed"})
```

- Lire un champ sur un recordset de plusieurs enregistrements lève `ValueError: Expected singleton`. `self.ensure_one()` documente et vérifie qu'on attend un seul enregistrement.
- Lire un champ sur un recordset **vide** renvoie la valeur « vide » (`False`, `0`, recordset vide), pas une erreur.
- Un Many2one non renseigné est un **recordset vide** du modèle cible, pas `None` : `if activity.entrepreneur_id:` fonctionne, et `activity.entrepreneur_id.name` vaut `False`.

### Opérations sur les recordsets

```python
lignes.mapped("amount")                   # [120.0, 80.0]  liste de valeurs
lignes.mapped("activity_id")              # recordset (dédoublonné) d'activités
lignes.mapped("activity_id.entrepreneur_id.email")
lignes.filtered(lambda l: l.amount > 100) # recordset filtré en Python
lignes.filtered("is_paid")                # raccourci : champ booléen vrai
lignes.sorted(key=lambda l: l.date, reverse=True)
lignes.sorted("date")
a | b      # union      a & b   # intersection      a - b   # différence
rec in lignes
lignes[0], lignes[:5]                     # indexation et slicing
```

## CRUD

```python
Activity = self.env["cooperative.activity"]

act = Activity.create({"name": "Menuiserie", "entrepreneur_id": partner.id})
acts = Activity.create([{"name": "A"}, {"name": "B"}])   # création par lot (préférable)

act.write({"state": "running"})          # écrit sur TOUS les enregistrements du recordset
act.name = "Ébénisterie"                 # équivalent à write pour un champ
act.unlink()                             # suppression

Activity.browse(42)                      # recordset à partir d'id (pas de requête, pas de vérif d'existence)
Activity.browse(42).exists()             # filtre les id qui n'existent plus
nouveau = act.copy({"name": "Copie"})    # duplique (sauf champs copy=False)
self.env.ref("base.main_company")        # enregistrement à partir de son XML id
```

### Rechercher : les domaines

```python
Activity.search([("state", "=", "running"), ("budget", ">", 1000)])          # ET implicite
Activity.search([("name", "ilike", "bois")], order="date_start desc", limit=10)
Activity.search_count([("state", "=", "draft")])
Activity.search_read([("state", "=", "draft")], ["name", "budget"])           # liste de dicts
```

Un domaine est une liste de **triplets** `(champ, opérateur, valeur)` combinés en **ET**. Pour le **OU** et le **NON**, on utilise une notation **préfixée** (polonaise) :

```python
# state = draft OU budget > 1000
["|", ("state", "=", "draft"), ("budget", ">", 1000)]

# (A OU B) ET C
["|", A, B, C]

# A OU B OU C : un "|" de moins que de conditions
["|", "|", A, B, C]
```

Opérateurs : `=`, `!=`, `>`, `>=`, `<`, `<=`, `in`, `not in`, `like`, `ilike` (insensible à la casse, `%` ajoutés autour), `=like`/`=ilike` (motif SQL tel quel), `child_of`, `parent_of`, `any`/`not any` (17+). On peut traverser les relations : `("entrepreneur_id.city", "=", "Paris")`.

### Écrire dans un One2many ou Many2many : `Command`

```python
from odoo import Command

act.write({
    "line_ids": [
        Command.create({"label": "Achat bois", "amount": 300}),   # crée et lie
        Command.update(ligne.id, {"amount": 350}),                # modifie
        Command.delete(autre.id),                                 # supprime l'enregistrement
    ],
    "tag_ids": [Command.set(tags.ids)],      # remplace toute la relation
})
# aussi : Command.link(id), Command.unlink(id) (retire sans supprimer), Command.clear()
```

Tu verras dans du code plus ancien la forme tuple équivalente : `(0, 0, vals)` = create, `(1, id, vals)` = update, `(2, id)` = delete, `(3, id)` = unlink, `(4, id)` = link, `(5,)` = clear, `(6, 0, ids)` = set.

## L'environnement

`self.env` contient le curseur de base de données, l'utilisateur et le contexte.

```python
self.env.user            # utilisateur courant (res.users)
self.env.company         # société courante
self.env.companies       # sociétés actives
self.env.context         # dict immuable (langue, fuseau, options…)
self.env.cr              # curseur SQL
self.env.lang

recs.sudo()                              # ignore droits d'accès et règles (superutilisateur)
recs.with_context(lang="fr_FR", tracking_disable=True)
recs.with_company(autre_societe)
recs.with_user(utilisateur)
```

`sudo()` est un outil puissant et dangereux : il contourne **toutes** les règles de sécurité. On l'utilise de façon ciblée (lire un paramètre système, créer un enregistrement technique), jamais pour « faire disparaître » une erreur d'accès sans comprendre.

Le contexte est **immuable** : `with_context` renvoie un **nouveau** recordset avec le contexte modifié.

## Cache, prefetch et performances

- L'ORM met en **cache** les valeurs lues. Accéder à un champ sur un enregistrement d'un recordset déclenche une requête pour **tous** les enregistrements du même ensemble (*prefetching*) : boucler sur 1 000 partenaires et lire `p.name` fait **une** requête, pas 1 000. Le N+1 classique est ainsi largement évité.
- Mais : `search` **dans** une boucle, ou `browse(id)` un par un, cassent ce mécanisme. Préfère une recherche globale puis `mapped`/`filtered`, ou `_read_group` pour des agrégats.
- Écrire du **SQL brut** (`self.env.cr.execute`) contourne l'ORM, ses droits et son cache : il faut alors vider/synchroniser le cache (`flush_model`, `invalidate_model`) et **toujours paramétrer** les requêtes.

<!-- QUIZ -->

### Que contient `self` dans une méthode d'un modèle Odoo ?
- [ ] Toujours un seul enregistrement
- [x] Un recordset : 0, 1 ou plusieurs enregistrements du modèle
- [ ] La classe du modèle
- [ ] Un dict des valeurs
> C'est pourquoi on boucle sur `self` (`for rec in self:`), ou on appelle `self.ensure_one()` si la méthode n'a de sens que pour un seul enregistrement.
[doc]: Odoo — ORM, recordsets | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#recordsets
[niveau]: facile

### Quel attribut donne le nom technique d'un nouveau modèle ?
- [ ] `_table`
- [x] `_name`
- [ ] `_model`
- [ ] `__name__`
> `_name = "cooperative.activity"` crée la table `cooperative_activity`. `_description` en donne le libellé lisible (son absence provoque un avertissement).
[doc]: Odoo — ORM, attributs de modèle | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.BaseModel._name
[niveau]: facile

### Quel champ représente « plusieurs lignes appartenant à une activité » sur le modèle activité ?
- [ ] `Many2one`
- [x] `One2many`
- [ ] `Many2many`
- [ ] `Reference`
> Le `One2many("cooperative.activity.line", "activity_id")` est l'inverse du `Many2one` `activity_id` déclaré sur les lignes. Il n'a pas de colonne propre.
[doc]: Odoo — ORM, champs relationnels | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#relational-fields
[niveau]: facile

### Que vaut `activity.entrepreneur_id` si le Many2one n'est pas renseigné ?
- [ ] `None`
- [ ] `0`
- [x] Un recordset vide de `res.partner` (évalué comme faux)
- [ ] Une exception
> On teste donc `if activity.entrepreneur_id:`. Lire un champ dessus (`activity.entrepreneur_id.name`) renvoie `False` sans erreur.
[doc]: Odoo — ORM, accès aux champs | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#field-access
[niveau]: facile

### Que se passe-t-il quand on lit `self.name` alors que `self` contient trois enregistrements ?
- [ ] On obtient le nom du premier
- [ ] On obtient une liste de trois noms
- [x] `ValueError: Expected singleton`
- [ ] On obtient `False`
> L'accès direct à un champ exige un seul enregistrement. Pour plusieurs : `self.mapped("name")`, ou une boucle.
[doc]: Odoo — ORM, accès aux champs | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#field-access
[niveau]: facile

### Que renvoie `lignes.mapped("activity_id")` ?
- [ ] Une liste d'id
- [x] Un recordset d'activités, sans doublons
- [ ] Une liste de recordsets
- [ ] Un dict
> Sur un champ relationnel, `mapped` renvoie l'union des enregistrements liés. Sur un champ simple, une liste de valeurs.
[doc]: Odoo — ORM, Model.mapped | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.mapped

### Quel domaine signifie « état brouillon OU budget supérieur à 1000 » ?
- [ ] `[("state", "=", "draft"), ("budget", ">", 1000)]`
- [x] `["|", ("state", "=", "draft"), ("budget", ">", 1000)]`
- [ ] `[("state", "=", "draft"), "|", ("budget", ">", 1000)]`
- [ ] `[("state", "=", "draft") or ("budget", ">", 1000)]`
> Sans opérateur, les conditions sont combinées en ET. Les opérateurs logiques `"|"`, `"&"`, `"!"` sont **préfixés** : ils s'appliquent aux deux termes qui suivent.
[doc]: Odoo — ORM, domaines de recherche | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#search-domains

### Comment écrire « A OU B OU C » dans un domaine ?
- [ ] `["|", A, B, C]`
- [x] `["|", "|", A, B, C]`
- [ ] `[A, "|", B, "|", C]`
- [ ] `["|", A, "|", B, "|", C]`
> Chaque `"|"` est binaire : il en faut un de moins que de conditions. `["|", A, B, C]` signifie (A OU B) ET C. La forme `["|", A, "|", B, C]` est aussi correcte, mais pas celle avec trois `"|"`.
[doc]: Odoo — ORM, domaines de recherche | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#search-domains
[niveau]: avancé

### Que fait `act.write({"state": "closed"})` si `act` contient 50 activités ?
- [ ] Il modifie seulement la première
- [x] Il modifie les 50 en une opération
- [ ] Il lève `Expected singleton`
- [ ] Il crée 50 nouvelles activités
> `write` s'applique à tout le recordset. C'est plus efficace qu'une boucle quand la valeur est la même pour tous.
[doc]: Odoo — ORM, Model.write | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.write
[niveau]: facile

### Que fait `Activity.browse(42)` ?
- [ ] Il lit l'enregistrement 42 en base et lève une erreur s'il n'existe pas
- [x] Il construit un recordset avec l'id 42, sans requête ni vérification d'existence
- [ ] Il ouvre la fiche dans le navigateur
- [ ] Il supprime l'enregistrement 42
> La lecture n'a lieu qu'à l'accès à un champ (et lève `MissingError` si l'id n'existe pas). `.exists()` filtre les id supprimés.
[doc]: Odoo — ORM, Model.browse | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.browse
[niveau]: intermédiaire

### Comment remplacer toutes les étiquettes d'une activité par le recordset `tags` ?
- [ ] `act.tag_ids = tags.ids`
- [x] `act.write({"tag_ids": [Command.set(tags.ids)]})`
- [ ] `act.write({"tag_ids": [Command.link(tags.ids)]})`
- [ ] `act.tag_ids.append(tags)`
> `Command.set(ids)` (ancien `(6, 0, ids)`) remplace la relation. `Command.link(id)` ajoute **un** enregistrement. (Affecter directement un recordset, `act.tag_ids = tags`, fonctionne aussi.)
[doc]: Odoo — ORM, Command | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.fields.Command
[niveau]: intermédiaire

### Quelle est la différence entre `Command.unlink(id)` et `Command.delete(id)` sur un One2many ?
- [ ] Aucune
- [x] `unlink` retire le lien sans supprimer l'enregistrement ; `delete` supprime l'enregistrement de la base
- [ ] `delete` retire le lien ; `unlink` supprime
- [ ] `unlink` n'existe pas
> Sur un One2many dont l'inverse est obligatoire, retirer le lien n'a pas de sens : on utilise `delete`. Sur un Many2many, `unlink` retire simplement l'association.
[doc]: Odoo — ORM, Command | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.fields.Command
[niveau]: avancé

### Que fait `recs.sudo()` ?
- [ ] Il connecte l'utilisateur en administrateur dans l'interface
- [x] Il renvoie le même recordset en mode superutilisateur : les droits d'accès et les règles d'enregistrement ne sont plus vérifiés
- [ ] Il exécute la commande Linux `sudo`
- [ ] Il commite la transaction
> À utiliser avec parcimonie, sur des opérations précises et justifiées. Un `sudo()` placé pour contourner une erreur d'accès peut exposer des données d'autres sociétés ou d'autres utilisateurs.
[doc]: Odoo — ORM, Model.sudo | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.sudo
[niveau]: facile

### Pourquoi `self.env.context["lang"] = "fr_FR"` ne fonctionne-t-il pas ?
- [ ] Parce que `lang` n'existe pas
- [x] Parce que le contexte est immuable : il faut `self.with_context(lang="fr_FR")`, qui renvoie un nouveau recordset
- [ ] Parce qu'il faut un `commit`
- [ ] Ça fonctionne
> L'environnement et son contexte sont figés pour garantir la cohérence du cache. `with_context` crée un nouvel environnement.
[doc]: Odoo — ORM, Model.with_context | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.with_context
[niveau]: intermédiaire

### Combien de requêtes SQL fait (à peu près) ce code pour lire les noms de 1 000 partenaires ?
```python
for p in self.env["res.partner"].search([]):
    print(p.name)
```
- [ ] 1 001
- [x] 2 : une pour la recherche, une pour lire les champs de tous les enregistrements (par lots)
- [ ] 1 000
- [ ] Aucune, tout est en mémoire
> C'est le **prefetching** : au premier accès à un champ, l'ORM lit ce champ (et les autres champs simples) pour tous les enregistrements du recordset d'origine, puis les sert depuis le cache.
[doc]: Odoo — Performances, prefetching | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/performance.html#batch-operations
[niveau]: avancé

### Quel code casse le prefetching et provoque de nombreuses requêtes ?
- [ ] `partners.mapped("name")`
- [x] `for pid in ids: self.env["res.partner"].search([("id", "=", pid)]).name`
- [ ] `for p in partners: p.name`
- [ ] `partners.filtered(lambda p: p.is_company)`
> Une recherche par itération exécute une requête à chaque tour, et chaque résultat est isolé. Mieux : `self.env["res.partner"].browse(ids)` puis boucle.
[doc]: Odoo — Performances | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/performance.html
[niveau]: intermédiaire

### Que deviennent par défaut les enregistrements `active = False` dans une recherche ?
- [ ] Ils sont inclus
- [x] Ils sont exclus (archivés) ; il faut `("active", "in", [True, False])` ou le contexte `active_test=False` pour les voir
- [ ] Ils sont supprimés
- [ ] La recherche lève une erreur
> Le champ `active` active l'archivage. L'archivage est préférable à la suppression pour des données référencées (partenaires, produits, activités).
[doc]: Odoo — ORM, champs réservés (active) | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#reserved-field-names
[niveau]: intermédiaire

### Comment Odoo stocke-t-il un champ `Datetime` ?
- [ ] Dans le fuseau de l'utilisateur
- [x] En UTC, sans fuseau ; la conversion vers le fuseau de l'utilisateur est faite à l'affichage
- [ ] En texte ISO avec fuseau
- [ ] En timestamp Unix
> Dans le code serveur, une `Datetime` est donc en UTC : pour « aujourd'hui pour l'utilisateur », utiliser `fields.Date.context_today(self)` ou `fields.Datetime.context_timestamp`.
[doc]: Odoo — ORM, champs date et datetime | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#date-time-fields
[niveau]: avancé
