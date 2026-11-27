---
id: odoo-logique
track: odoo
order: 3
title: Logique métier et héritage des modèles
level: Avancé
summary: Champs calculés (depends, store, inverse, related), onchange, contraintes Python et SQL, surcharge de create/write/unlink, ondelete, et les trois héritages d'Odoo (extension, prototype, délégation).
---

Un module de gestion pour une coopérative, c'est surtout de la **logique métier** : calculer le chiffre d'affaires d'une activité, empêcher de clôturer une activité qui a des factures ouvertes, compléter automatiquement un champ, ajouter une information à la fiche partenaire existante. Ce chapitre couvre les outils qu'Odoo donne pour ça, et la façon d'**étendre** des modèles existants sans toucher à leur code.

## Champs calculés

```python
class CooperativeActivity(models.Model):
    _name = "cooperative.activity"

    line_ids = fields.One2many("cooperative.activity.line", "activity_id")
    amount_total = fields.Monetary(compute="_compute_amount_total", store=True, currency_field="currency_id")
    line_count = fields.Integer(compute="_compute_amount_total")

    @api.depends("line_ids.amount")
    def _compute_amount_total(self):
        for activity in self:
            activity.amount_total = sum(activity.line_ids.mapped("amount"))
            activity.line_count = len(activity.line_ids)
```

Règles :

- La méthode reçoit un recordset et **doit affecter une valeur à chaque enregistrement**, dans tous les cas (sinon : `ValueError: Compute method failed to assign`). Pas de `if` sans `else`.
- `@api.depends` liste les champs dont dépend le calcul, y compris à travers les relations (`"line_ids.amount"`). L'ORM s'en sert pour savoir **quand recalculer**. Une dépendance oubliée = une valeur stockée qui devient fausse.
- **Non stocké** (par défaut) : calculé à chaque lecture, pas de colonne, pas de recherche ni de tri possible (sauf avec une méthode `search=`).
- **`store=True`** : stocké en base, recalculé quand une dépendance change ; cherchable, triable, groupable. Coût : recalculs à l'écriture, et calcul initial à l'installation sur toutes les lignes existantes.
- Une même méthode peut calculer **plusieurs champs**.
- `@api.depends_context("company")` : le résultat dépend du contexte.
- Un champ calculé est en **lecture seule**, sauf si on fournit `inverse="_inverse_..."` qui reporte la valeur saisie sur les champs sources.

### Champs related

```python
entrepreneur_email = fields.Char(related="entrepreneur_id.email")
currency_id = fields.Many2one(related="company_id.currency_id", store=True)
```

Un `related` est un champ calculé qui suit un chemin. Non stocké par défaut ; `readonly=False` permet d'écrire au travers (ce qui modifie l'enregistrement cible !).

## onchange

```python
@api.onchange("entrepreneur_id")
def _onchange_entrepreneur_id(self):
    if self.entrepreneur_id and not self.email:
        self.email = self.entrepreneur_id.email
```

`@api.onchange` ne s'exécute que **dans un formulaire de l'interface**, quand l'utilisateur modifie le champ. Il ne s'exécute **pas** lors d'un `create` ou `write` en Python, d'un import, ou d'un appel RPC. Une règle qui doit **toujours** s'appliquer ne doit donc pas reposer sur un onchange. Depuis Odoo 13, la bonne pratique est souvent un **champ calculé stocké avec `readonly=False`** : il propose une valeur par défaut calculée, modifiable par l'utilisateur, et fonctionne aussi hors de l'interface.

## Contraintes

### Contraintes Python

```python
from odoo.exceptions import ValidationError

@api.constrains("date_start", "date_end")
def _check_dates(self):
    for activity in self:
        if activity.date_end and activity.date_end < activity.date_start:
            raise ValidationError(self.env._("La date de fin précède la date de début."))
```

- Déclenchée après `create`/`write`, **seulement si l'un des champs listés fait partie des valeurs écrites**.
- Les chemins pointés (`"line_ids.amount"`) ne sont **pas** supportés dans `@api.constrains` (ignorés).
- Lever `ValidationError` annule toute la transaction.

### Contraintes SQL

```python
# Odoo ≤ 18
_sql_constraints = [
    ("code_company_uniq", "unique(code, company_id)", "Le code doit être unique par société."),
]

# Odoo 19
_code_company_uniq = models.Constraint("unique(code, company_id)", "Le code doit être unique par société.")
```

Une contrainte SQL est garantie par PostgreSQL, y compris en cas d'accès concurrents : c'est la seule façon fiable d'assurer l'**unicité**. Une contrainte Python « vérifier qu'aucun autre enregistrement n'a ce code » peut être contournée par deux transactions simultanées.

## Surcharger create, write, unlink

```python
@api.model_create_multi
def create(self, vals_list):
    for vals in vals_list:
        if not vals.get("code"):
            vals["code"] = self.env["ir.sequence"].next_by_code("cooperative.activity")
    activities = super().create(vals_list)
    activities._notify_team()
    return activities

def write(self, vals):
    if "state" in vals and vals["state"] == "closed":
        self._check_can_close()
    return super().write(vals)

@api.ondelete(at_uninstall=False)
def _unlink_except_running(self):
    if any(a.state == "running" for a in self):
        raise UserError(self.env._("Impossible de supprimer une activité en cours."))
```

- `create` reçoit une **liste** de dicts (`@api.model_create_multi`) : surcharge toujours la version multi.
- **Toujours appeler `super()`** et **renvoyer son résultat**.
- Pour bloquer une suppression, utilise `@api.ondelete(at_uninstall=False)` plutôt que surcharger `unlink` : la vérification est ignorée lors de la **désinstallation** du module (sinon la désinstallation échouerait).
- Évite d'écrire dans `self` à l'intérieur de `write` (récursion) ; préfère un champ calculé ou un `super().write({...})` combiné.
- Les messages destinés aux utilisateurs sont **traduisibles** : `self.env._("...")` (Odoo 18+) ou `_("...")` importé de `odoo` (versions précédentes).

### Les méthodes d'action

Une méthode publique appelée par un bouton (`type="object"`) :

```python
def action_start(self):
    for activity in self:
        if activity.state != "draft":
            raise UserError(self.env._("Seule une activité en brouillon peut démarrer."))
    self.write({"state": "running"})
    return True     # ou un dict d'action pour ouvrir une autre vue
```

## Les trois héritages d'Odoo

### 1. Extension (le plus courant)

```python
class ResPartner(models.Model):
    _inherit = "res.partner"            # pas de _name : on MODIFIE le modèle existant

    is_entrepreneur = fields.Boolean()
    activity_ids = fields.One2many("cooperative.activity", "entrepreneur_id")

    def _compute_display_name(self):     # surcharge d'une méthode existante
        super()._compute_display_name()
        for partner in self.filtered("is_entrepreneur"):
            partner.display_name = f"{partner.display_name} (entrepreneur·e)"
```

Même table (`res_partner`), mêmes enregistrements : les nouveaux champs deviennent des colonnes de la table existante, et tous les modules voient le modèle étendu. C'est ainsi que **tous** les modules OCA ajoutent des fonctionnalités.

### 2. Prototype (copie)

```python
class CooperativeContract(models.Model):
    _name = "cooperative.contract"       # nouveau modèle…
    _inherit = ["mail.thread", "mail.activity.mixin"]   # …qui reçoit champs et méthodes de ces modèles
```

`_name` **et** `_inherit` différents : un **nouveau** modèle, avec sa propre table, qui copie les champs et méthodes des modèles hérités. C'est ainsi qu'on ajoute le *chatter* (`mail.thread`) à un modèle.

### 3. Délégation

```python
class CooperativeMember(models.Model):
    _name = "cooperative.member"
    _inherits = {"res.partner": "partner_id"}

    partner_id = fields.Many2one("res.partner", required=True, ondelete="cascade")
    entry_date = fields.Date()
```

Chaque membre est **lié** à un partenaire ; les champs du partenaire (`name`, `email`…) sont accessibles directement sur le membre, mais **stockés sur le partenaire**. C'est de la composition : `res.users` fonctionne ainsi avec `res.partner`. Les **méthodes** ne sont pas héritées.

| | `_name` | `_inherit` | `_inherits` | Table |
| --- | --- | --- | --- | --- |
| Extension | absent (ou identique) | modèle existant | | existante |
| Prototype | nouveau | modèle(s) source | | nouvelle, avec les champs copiés |
| Délégation | nouveau | | `{modèle: champ}` | nouvelle + lien vers l'existante |

<!-- QUIZ -->

### Que doit faire une méthode de calcul (`compute`) ?
- [ ] Renvoyer la valeur calculée
- [x] Affecter une valeur au champ pour chaque enregistrement de `self`
- [ ] Écrire la valeur avec `write()`
- [ ] Renvoyer un dict
> La méthode ne renvoie rien : elle affecte `rec.champ = valeur` pour **chaque** enregistrement, sinon l'ORM lève une erreur « Compute method failed to assign ».
[doc]: Odoo — ORM, champs calculés | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#computed-fields
[niveau]: facile

### Quel est le problème de ce calcul ?
```python
@api.depends("line_ids.amount")
def _compute_amount_total(self):
    for activity in self:
        if activity.line_ids:
            activity.amount_total = sum(activity.line_ids.mapped("amount"))
```
- [ ] `mapped` ne fonctionne pas sur un One2many
- [x] Les activités sans ligne ne reçoivent aucune valeur : erreur « Compute method failed to assign »
- [ ] Il manque `store=True`
- [ ] `@api.depends` ne supporte pas les chemins
> Chaque enregistrement doit recevoir une valeur. Ici, `sum([])` vaut 0 : on peut simplement retirer le `if`.
[doc]: Odoo — ORM, champs calculés | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#computed-fields
[niveau]: intermédiaire

### Quelles sont les conséquences de `store=True` sur un champ calculé ? (plusieurs réponses)
- [x] La valeur est stockée en base et recalculée quand une dépendance de `@api.depends` change
- [x] Le champ devient utilisable pour rechercher, trier et grouper
- [x] Le champ est calculé pour tous les enregistrements existants à l'installation ou à la mise à jour du module
- [ ] La méthode de calcul n'est plus jamais appelée
> Stocker coûte des recalculs à l'écriture, mais permet le filtrage et le regroupement dans les vues et rapports.
[doc]: Odoo — ORM, champs calculés | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#computed-fields

### Un champ calculé stocké dépend de `line_ids.amount`, mais tu n'as déclaré que `@api.depends("line_ids")`. Que se passe-t-il ?
- [ ] Rien, Odoo détecte les dépendances automatiquement
- [x] Modifier le montant d'une ligne existante ne déclenche pas de recalcul : la valeur stockée devient fausse
- [ ] Une erreur au démarrage
- [ ] Le champ n'est jamais calculé
> L'ORM ne recalcule que sur les dépendances déclarées. Ajouter ou retirer une ligne déclencherait le recalcul, mais pas la modification d'un montant.
[doc]: Odoo — ORM, api.depends | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.api.depends
[niveau]: intermédiaire

### Quand une méthode `@api.onchange` s'exécute-t-elle ?
- [ ] À chaque `write` sur le champ
- [ ] À chaque `create`
- [x] Uniquement dans un formulaire de l'interface, quand l'utilisateur modifie le champ
- [ ] À chaque lecture du champ
> Un `create` en Python, un import CSV ou un appel RPC ne déclenchent pas les onchange. Une règle qui doit toujours s'appliquer va dans un compute, une contrainte ou une surcharge de `create`/`write`.
[doc]: Odoo — ORM, api.onchange | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.api.onchange
[niveau]: facile

### Quand une contrainte `@api.constrains("date_end")` est-elle vérifiée ?
- [ ] À chaque lecture de l'enregistrement
- [x] Après un `create` ou `write` dont les valeurs contiennent `date_end`
- [ ] Uniquement à l'installation du module
- [ ] Toutes les nuits par un cron
> Si un `write` ne touche que `name`, la contrainte n'est pas réévaluée. Liste donc **tous** les champs qui peuvent rendre la contrainte fausse.
[doc]: Odoo — ORM, api.constrains | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.api.constrains

### Que se passe-t-il avec `@api.constrains("line_ids.amount")` ?
- [ ] La contrainte est vérifiée quand un montant de ligne change
- [x] Les chemins pointés ne sont pas supportés par `@api.constrains` : la dépendance sur le sous-champ est ignorée
- [ ] Une erreur SQL
- [ ] La contrainte est vérifiée sur toutes les lignes de la base
> `@api.constrains` n'accepte que des noms de champs simples. Pour réagir à une modification des lignes, on met la contrainte sur le modèle des lignes, ou on liste `line_ids`.
[doc]: Odoo — ORM, api.constrains | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.api.constrains
[niveau]: avancé

### Pour garantir qu'un code d'activité est unique par société, même avec des saisies simultanées, que faut-il utiliser ?
- [ ] Un `@api.constrains` qui fait un `search_count`
- [ ] Un `@api.onchange`
- [x] Une contrainte SQL `unique(code, company_id)`
- [ ] Un champ calculé
> Seule la base garantit l'unicité face à deux transactions concurrentes. En Odoo ≤ 18 : `_sql_constraints` ; en Odoo 19 : un attribut `models.Constraint(...)`.
[doc]: Odoo — ORM, contraintes SQL | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.BaseModel._sql_constraints
[niveau]: intermédiaire

### Quelle signature utiliser pour surcharger `create` dans les versions récentes d'Odoo ?
- [ ] `def create(self, vals):` avec `@api.model`
- [x] `def create(self, vals_list):` avec `@api.model_create_multi`
- [ ] `def create(self, **vals):`
- [ ] `def create(cls, vals):` avec `@classmethod`
> `create` reçoit une liste de dicts pour créer en lot. La surcharge doit boucler sur `vals_list`, appeler `super().create(vals_list)` et renvoyer le résultat.
[doc]: Odoo — ORM, Model.create | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.create
[niveau]: intermédiaire

### Quel est le bug de cette surcharge ?
```python
def write(self, vals):
    if vals.get("state") == "closed":
        self._check_can_close()
    super().write(vals)
```
- [ ] Il faut `super(ResPartner, self)`
- [x] Le résultat de `super().write(vals)` n'est pas renvoyé
- [ ] `vals.get` n'existe pas
- [ ] `write` ne peut pas être surchargé
> `write` doit renvoyer `True`. Un appelant (ou une autre surcharge) qui teste le résultat sera trompé. Règle générale : `return super()...`.
[doc]: Odoo — ORM, Model.write | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.write
[niveau]: intermédiaire

### Pourquoi préférer `@api.ondelete(at_uninstall=False)` à une surcharge de `unlink` pour interdire une suppression ?
- [ ] C'est plus rapide
- [x] La vérification est ignorée lors de la désinstallation du module, qui doit pouvoir supprimer ses données sans être bloquée
- [ ] `unlink` ne peut pas être surchargé
- [ ] Pour que la suppression soit asynchrone
> Une surcharge de `unlink` qui lève une erreur empêcherait de désinstaller le module. `@api.ondelete` est prévu pour ce cas.
[doc]: Odoo — ORM, api.ondelete | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.api.ondelete
[niveau]: avancé

### Que fait `_inherit = "res.partner"` sans `_name` ?
- [ ] Il crée un nouveau modèle copié de `res.partner`
- [x] Il étend le modèle `res.partner` existant : nouveaux champs dans la même table, méthodes surchargées pour tous
- [ ] Il crée une table de liaison
- [ ] Il crée une vue
> C'est l'héritage par extension, le mécanisme principal des modules OCA. Les autres modules voient le modèle modifié.
[doc]: Odoo — ORM, héritage et extension | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#inheritance-and-extension
[niveau]: facile

### Quel est l'effet de `_name = "cooperative.contract"` avec `_inherit = ["mail.thread"]` ?
- [ ] Le modèle `mail.thread` est renommé
- [x] Un nouveau modèle, avec sa table, qui reçoit les champs et méthodes de `mail.thread` (chatter, suivi)
- [ ] Les contrats sont stockés dans la table de `mail.thread`
- [ ] Une erreur, `_name` et `_inherit` sont incompatibles
> C'est l'héritage « prototype ». `mail.thread` étant un `AbstractModel`, c'est la façon standard d'ajouter messagerie et historique à un modèle.
[doc]: Odoo — ORM, héritage classique | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#classical-inheritance
[niveau]: intermédiaire

### Avec `_inherits = {"res.partner": "partner_id"}`, où est stocké le champ `email` d'un membre ?
- [ ] Dans la table du membre
- [x] Dans la table `res_partner`, sur le partenaire lié par `partner_id`
- [ ] Dans les deux tables
- [ ] Dans un champ JSON
> L'héritage par délégation donne accès aux champs du modèle parent au travers du Many2one, sans les dupliquer. Les méthodes du parent ne sont pas héritées. Exemple natif : `res.users` délègue à `res.partner`.
[doc]: Odoo — ORM, délégation | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#delegation
[niveau]: avancé

### Quelle approche est recommandée pour proposer une valeur par défaut calculée, modifiable par l'utilisateur, et qui fonctionne aussi lors d'un `create` en Python ?
- [ ] Un `@api.onchange`
- [x] Un champ calculé stocké avec `readonly=False`
- [ ] Une contrainte
- [ ] Un champ `related`
> Le calcul s'applique dès que les dépendances changent (interface ou code), et l'utilisateur peut écraser la valeur. Les onchange ne s'appliquent que dans les formulaires.
[doc]: Odoo — ORM, champs calculés | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#computed-fields
[niveau]: avancé

### Que se passe-t-il si une méthode appelée par un bouton lève `UserError` après avoir déjà fait des `write` ?
- [ ] Les `write` déjà faits sont conservés
- [x] Toute la transaction est annulée : aucun `write` n'est conservé, et l'utilisateur voit le message
- [ ] Seul le dernier `write` est annulé
- [ ] Le serveur redémarre
> Chaque requête RPC est une transaction. Une exception non attrapée provoque un rollback complet, ce qui garantit la cohérence des données.
[doc]: Odoo — ORM, exceptions | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#exceptions
[niveau]: intermédiaire

### Un `related="entrepreneur_id.email"` avec `readonly=False` : que fait une modification du champ sur l'activité ?
- [ ] Elle est ignorée
- [x] Elle modifie l'e-mail du partenaire lié
- [ ] Elle crée un nouveau partenaire
- [ ] Elle copie l'e-mail dans la table des activités
> Un `related` est un raccourci vers le champ cible : écrire au travers modifie l'enregistrement cible, ce qui peut surprendre l'utilisateur.
[doc]: Odoo — ORM, champs related | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#related-fields
[niveau]: avancé
