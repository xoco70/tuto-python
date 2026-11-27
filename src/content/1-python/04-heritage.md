---
id: py-heritage
track: python
order: 4
title: Héritage, MRO et polymorphisme
level: Intermédiaire
summary: Héritage simple et multiple, super(), MRO (linéarisation C3), mixins, classes abstraites, duck typing, Protocol, composition et ce que tout ça devient dans Odoo.
---

C'est **le** chapitre à maîtriser pour Odoo. Tout le système d'extension d'Odoo (et donc des modules OCA) repose sur un principe : chaque module **ajoute une classe** dans la chaîne d'héritage d'un modèle, et chaque surcharge **appelle `super()`** pour laisser les autres modules faire leur travail. Si tu comprends le MRO et `super()` coopératif, tu comprends comment 15 modules peuvent modifier `sale.order.action_confirm` sans se marcher dessus.

## Héritage simple

```python
class Document:
    def __init__(self, numero):
        self.numero = numero

    def valider(self):
        print(f"{self.numero} validé")

class Facture(Document):
    def __init__(self, numero, montant):
        super().__init__(numero)          # initialise la partie Document
        self.montant = montant

    def valider(self):                    # surcharge (override)
        if self.montant <= 0:
            raise ValueError("montant nul")
        super().valider()                 # étend le comportement parent
```

- Si une sous-classe définit `__init__` sans appeler `super().__init__()`, l'initialisation du parent **n'a pas lieu** (les attributs du parent n'existent pas).
- `isinstance(obj, Document)` est vrai pour une `Facture` ; `issubclass(Facture, Document)` aussi.
- Toute classe hérite implicitement de `object`.

## Héritage multiple et MRO

Python autorise plusieurs classes parentes. Pour savoir **dans quel ordre** chercher un attribut, il calcule le **MRO** (*Method Resolution Order*) avec l'algorithme de linéarisation **C3** :

```python
class A:
    def f(self): return ["A"]
class B(A):
    def f(self): return ["B"] + super().f()
class C(A):
    def f(self): return ["C"] + super().f()
class D(B, C):
    def f(self): return ["D"] + super().f()

D.__mro__      # (D, B, C, A, object)
D().f()        # ['D', 'B', 'C', 'A']
```

Règles de C3, en pratique :

1. Une classe passe **avant ses parents**.
2. Les parents sont gardés **dans l'ordre de déclaration** (`B` avant `C`).
3. Une classe commune (`A`) n'apparaît **qu'une fois**, après tous ses enfants.

Si ces contraintes sont contradictoires (`class Z(X, Y)` alors que `Y` hérite de `X`), Python lève une `TypeError` à la définition de la classe.

### `super()` ne veut pas dire « mon parent »

`super()` signifie « **la classe suivante dans le MRO de l'objet réel** ». Dans l'exemple, le `super()` de `B` appelle `C.f`, alors que `B` ne connaît même pas `C` ! C'est l'**héritage coopératif** : chaque classe fait sa part et passe la main.

Conditions pour que ça marche :

- **Chaque** surcharge appelle `super()`. Une seule classe qui oublie, et la chaîne est coupée pour toutes les suivantes.
- Les signatures sont compatibles : on accepte et transmet `*args, **kwargs` si besoin.

## Mixins

Un **mixin** est une petite classe qui apporte un comportement transversal, sans être utilisable seule :

```python
class HorodatageMixin:
    def sauvegarder(self):
        self.modifie_le = datetime.now()
        return super().sauvegarder()

class Contrat(HorodatageMixin, BaseModele):
    ...
```

Le mixin se place **à gauche** de la classe de base, pour passer avant elle dans le MRO. Odoo en fournit beaucoup sous forme de modèles abstraits : `mail.thread` (historique et messagerie), `mail.activity.mixin` (activités), `portal.mixin`…

## Ce que ça devient dans Odoo

Dans Odoo, on n'écrit pas `class SaleOrder(BaseSaleOrder)`. On écrit :

```python
from odoo import models

class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_confirm(self):
        res = super().action_confirm()
        for commande in self:
            commande._notifier_cooperative()
        return res
```

Au démarrage, Odoo construit **dynamiquement** une classe finale pour `sale.order` dont les parents sont **toutes** les classes déclarant `_inherit = "sale.order"`, dans l'ordre de dépendance des modules. Le MRO de cette classe ressemble à `(module_le_plus_récent, ..., sale_stock, sale, ..., BaseModel)`. Ton `super()` appelle donc la version du module installé **avant** le tien, pas forcément celle du module `sale`.

Conséquences :

- **Toujours appeler `super()`**, et en renvoyer le résultat. Ne pas le faire casse les modules installés après ou avant.
- Faire son travail **avant** ou **après** `super()` est un vrai choix : avant pour valider ou modifier les valeurs, après pour réagir à un enregistrement créé.
- L'ordre est donné par les **dépendances** du manifeste (`depends`) : si ton module doit passer après un autre, il doit en dépendre.

## Classes abstraites

```python
from abc import ABC, abstractmethod

class Connecteur(ABC):
    @abstractmethod
    def envoyer(self, message): ...

    def envoyer_tous(self, messages):     # méthode concrète qui utilise l'abstraite
        for m in messages:
            self.envoyer(m)

Connecteur()          # TypeError : impossible d'instancier une classe abstraite
```

Une sous-classe qui n'implémente pas **toutes** les méthodes abstraites reste abstraite. Odoo a sa propre notion : `models.AbstractModel` (pas de table en base, sert de base ou de mixin).

## Duck typing et Protocol

« Si ça marche comme un canard et cancane comme un canard… » : Python ne vérifie pas les types à l'appel, il essaie d'utiliser l'objet. Tout objet ayant une méthode `read()` peut servir de « fichier ».

Pour documenter et vérifier statiquement ce contrat sans imposer d'héritage, on utilise `typing.Protocol` (typage **structurel**) :

```python
from typing import Protocol

class Exportable(Protocol):
    def vers_csv(self) -> str: ...

def exporter(objets: list[Exportable]) -> None: ...
```

N'importe quelle classe qui a une méthode `vers_csv() -> str` est acceptée par le vérificateur de types (mypy, Pyright), sans hériter de `Exportable`.

## Composition ou héritage ?

L'héritage exprime « **est un** » ; la composition « **a un** ». Une `Facture` *est un* `Document` ; elle *a des* lignes et *a un* client. Préfère la composition quand tu veux réutiliser un comportement sans hériter de toute une interface. Dans Odoo, la composition s'exprime par des **champs relationnels** (`Many2one`, `One2many`), et `_inherits` (délégation) est une forme de composition déguisée en héritage.

## Pour aller plus loin : tout est objet, même les classes

Une classe est elle-même un objet, instance de `type` (sa **métaclasse**). Odoo utilise une métaclasse (`MetaModel`) pour enregistrer chaque classe de modèle au moment de sa définition. Le hook plus simple `__init_subclass__` permet de réagir à la création d'une sous-classe sans écrire de métaclasse.

<!-- QUIZ -->

### Que fait `super().__init__(numero)` dans le `__init__` d'une sous-classe ?
- [ ] Il crée une nouvelle instance du parent
- [x] Il appelle l'initialisation de la classe suivante dans le MRO (le parent, en héritage simple) sur l'objet courant
- [ ] Il copie les attributs du parent
- [ ] Il est automatique, l'écrire ne sert à rien
> Si la sous-classe définit son propre `__init__`, celui du parent n'est **pas** appelé automatiquement : il faut le faire via `super()`.
[doc]: Python — Fonctions natives, super | https://docs.python.org/fr/3/library/functions.html#super
[niveau]: facile

### Qu'affiche ce code ?
```python
class P:
    def __init__(self):
        self.x = 1

class E(P):
    def __init__(self):
        self.y = 2

print(E().x)
```
- [ ] `1`
- [ ] `None`
- [x] `AttributeError`
- [ ] `2`
> `E.__init__` remplace `P.__init__` sans l'appeler : `x` n'est jamais créé. Il manque `super().__init__()`.
[doc]: Python — Tutoriel, héritage | https://docs.python.org/fr/3/tutorial/classes.html#inheritance
[niveau]: facile

### Que renvoie `isinstance(True, int)` ?
- [x] `True`
- [ ] `False`
- [ ] `TypeError`
- [ ] `None`
> `bool` est une sous-classe de `int`. `isinstance` tient compte de l'héritage, contrairement à `type(x) is int`.
[doc]: Python — Fonctions natives, isinstance | https://docs.python.org/fr/3/library/functions.html#isinstance
[niveau]: facile

### Quelle relation exprime l'héritage, par opposition à la composition ?
- [x] « est un » (une Facture est un Document)
- [ ] « a un » (une Facture a un client)
- [ ] « utilise un »
- [ ] « contient plusieurs »
> L'héritage modélise une spécialisation ; la composition (un attribut qui référence un autre objet) modélise une possession ou une collaboration.
[doc]: Python — Tutoriel, classes | https://docs.python.org/fr/3/tutorial/classes.html
[niveau]: facile

### Quel est le MRO de `D` ?
```python
class A: ...
class B(A): ...
class C(A): ...
class D(B, C): ...
```
- [ ] `D, B, A, C, A, object`
- [x] `D, B, C, A, object`
- [ ] `D, C, B, A, object`
- [ ] `D, B, A, C, object`
> Linéarisation C3 : une classe avant ses parents, parents dans l'ordre de déclaration, et `A` (commun à `B` et `C`) une seule fois après ses deux enfants.
[doc]: Python — L'ordre de résolution des méthodes (MRO) | https://docs.python.org/fr/3/howto/mro.html

### Avec ce code, qu'affiche `D().f()` ?
```python
class A:
    def f(self): return ["A"]
class B(A):
    def f(self): return ["B"] + super().f()
class C(A):
    def f(self): return ["C"] + super().f()
class D(B, C):
    def f(self): return ["D"] + super().f()
```
- [ ] `['D', 'B', 'A']`
- [x] `['D', 'B', 'C', 'A']`
- [ ] `['D', 'B', 'A', 'C', 'A']`
- [ ] `['D', 'C', 'B', 'A']`
> Le `super()` de `B` désigne la classe suivante **dans le MRO de l'objet** (`D, B, C, A`), donc `C`, alors que `B` n'hérite pas de `C`. C'est l'héritage coopératif.
[doc]: Python — Fonctions natives, super | https://docs.python.org/fr/3/library/functions.html#super
[niveau]: avancé

### Que se passe-t-il à la définition de `class Z(X, Y)` si `Y` hérite de `X` ?
- [ ] Python ignore `X`
- [x] `TypeError` : impossible de calculer un MRO cohérent
- [ ] `Z` hérite seulement de `Y`
- [ ] Ça fonctionne, `X` passe avant `Y`
> On demande `X` avant `Y`, mais `Y` (enfant de `X`) doit passer avant `X`. C3 détecte la contradiction. `class Z(Y, X)` fonctionne.
[doc]: Python — L'ordre de résolution des méthodes (MRO) | https://docs.python.org/fr/3/howto/mro.html
[niveau]: avancé

### Dans une chaîne d'héritage coopératif, que se passe-t-il si une classe du milieu oublie d'appeler `super()` ?
- [ ] Python l'appelle automatiquement
- [x] Les classes situées après elle dans le MRO ne sont jamais appelées pour cette méthode
- [ ] Une exception est levée
- [ ] Seule la classe de base est sautée
> La chaîne est coupée. Dans Odoo, c'est un bug classique : un module qui surcharge `write` sans `super()` empêche l'écriture réelle et les comportements de tous les autres modules.
[doc]: Python — Fonctions natives, super | https://docs.python.org/fr/3/library/functions.html#super

### Pourquoi place-t-on un mixin à gauche de la classe de base (`class Contrat(HorodatageMixin, BaseModele)`) ?
- [ ] C'est une obligation syntaxique
- [x] Pour que ses méthodes passent avant celles de la classe de base dans le MRO, et que son `super()` appelle la classe de base
- [ ] Pour qu'il soit instancié en premier
- [ ] L'ordre n'a pas d'importance
> Les parents sont parcourus de gauche à droite. À droite, le mixin passerait après `BaseModele`, dont la méthode serait appelée en premier (et peut-être sans `super()`).
[doc]: Python — Tutoriel, héritage multiple | https://docs.python.org/fr/3/tutorial/classes.html#multiple-inheritance

### Que se passe-t-il si on instancie une classe ABC qui n'implémente pas toutes ses méthodes `@abstractmethod` ?
- [ ] La méthode manquante renvoie `None`
- [x] `TypeError` à l'instanciation
- [ ] `NotImplementedError` à l'appel de la méthode seulement
- [ ] Rien, `@abstractmethod` est purement documentaire
> Le contrôle a lieu à la création de l'objet. Une sous-classe qui n'implémente pas tout reste abstraite.
[doc]: Python — Module abc | https://docs.python.org/fr/3/library/abc.html#abc.abstractmethod

### Qu'est-ce que le duck typing ?
- [ ] Un typage strict vérifié à l'exécution
- [x] Utiliser un objet pour ce qu'il sait faire (ses méthodes) plutôt que pour son type déclaré
- [ ] Une bibliothèque de typage
- [ ] Une forme d'héritage multiple
> Une fonction qui appelle `obj.read()` accepte un fichier, un `io.StringIO`, une réponse HTTP… tout ce qui a `read()`.
[doc]: Python — Glossaire : duck-typing | https://docs.python.org/fr/3/glossary.html#term-duck-typing
[niveau]: facile

### À quoi sert `typing.Protocol` ?
- [ ] À forcer l'héritage d'une interface
- [x] À décrire une interface structurelle : toute classe ayant les bonnes méthodes est compatible pour le vérificateur de types, sans en hériter
- [ ] À vérifier les types à l'exécution automatiquement
- [ ] À créer des classes abstraites instanciables
> C'est la version « typée statiquement » du duck typing (PEP 544). Les vérifications sont faites par mypy ou Pyright, pas par l'interpréteur (sauf `@runtime_checkable` avec `isinstance`).
[doc]: Python — typing.Protocol | https://docs.python.org/fr/3/library/typing.html#typing.Protocol

### Dans Odoo, que désigne le `super()` d'une méthode `action_confirm` surchargée par ton module via `_inherit = "sale.order"` ?
- [ ] Toujours la méthode définie dans le module `sale`
- [x] La classe suivante dans le MRO construit par Odoo, c'est-à-dire la surcharge du module chargé juste avant le tien (ou `sale` s'il n'y en a pas)
- [ ] La méthode de `models.Model`
- [ ] Une méthode vide
> Odoo assemble une classe finale dont les parents sont toutes les classes `_inherit` du modèle, dans l'ordre de chargement des modules (déterminé par les dépendances). Chaque `super()` passe au suivant.
[doc]: Odoo — ORM, héritage et extension | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#inheritance-and-extension
[niveau]: avancé

### Dans une surcharge Odoo de `create`, quand faut-il agir avant `super()` plutôt qu'après ?
- [x] Avant, pour valider ou compléter les valeurs (`vals`) qui vont être écrites
- [x] Après, pour agir sur les enregistrements créés (ils ont un `id`), par exemple envoyer une notification
- [ ] Toujours avant, c'est une règle Odoo
- [ ] Peu importe, le résultat est identique
> Avant `super()`, l'enregistrement n'existe pas encore ; après, `super()` a renvoyé le recordset créé. Il faut ensuite **renvoyer** ce résultat.
[doc]: Odoo — ORM, Model.create | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.Model.create

### Pourquoi est-il important, dans un module Odoo, de déclarer dans `depends` les modules dont tu surcharges les méthodes ?
- [ ] Pour accélérer le chargement
- [x] Parce que l'ordre de chargement (et donc l'ordre dans le MRO) dépend des dépendances : sans elles, ta surcharge peut passer avant la méthode que tu veux étendre, ou le modèle peut ne pas exister
- [ ] Ce n'est utile que pour l'affichage dans l'App Store
- [ ] Pour que les tests passent
> Odoo trie les modules selon le graphe de dépendances. Un `_inherit` sur un modèle d'un module non déclaré dans `depends` peut échouer (« modèle inexistant ») selon l'ordre d'installation.
[doc]: Odoo — Manifeste du module | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/module.html#manifest
[niveau]: intermédiaire

### Qu'est-ce qu'un `models.AbstractModel` dans Odoo ?
- [ ] Un modèle dont toutes les méthodes sont abstraites au sens de `abc`
- [x] Un modèle sans table en base, utilisé comme base commune ou mixin pour d'autres modèles (ex. `mail.thread`)
- [ ] Un modèle en lecture seule
- [ ] Un modèle stocké en mémoire seulement le temps d'un assistant
> Les modèles transitoires (assistants) sont des `TransientModel`. `AbstractModel` sert à factoriser des champs et méthodes, hérités via `_inherit = ["mail.thread"]`.
[doc]: Odoo — ORM, AbstractModel | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#odoo.models.AbstractModel
[niveau]: intermédiaire

### Que vaut `type(int)` ?
- [ ] `int`
- [ ] `object`
- [x] `type`
- [ ] `class`
> Les classes sont des objets, instances de leur **métaclasse**, `type` par défaut. Odoo utilise une métaclasse pour enregistrer chaque classe de modèle à sa définition.
[doc]: Python — Modèle de données, métaclasses | https://docs.python.org/fr/3/reference/datamodel.html#metaclasses
[niveau]: avancé
