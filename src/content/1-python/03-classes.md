---
id: py-classes
track: python
order: 3
title: Classes et objets
level: Intermédiaire
summary: Classes, self et __init__, attributs d'instance et de classe, méthodes, property, classmethod, staticmethod, encapsulation, __repr__, __eq__ et dataclasses.
---

L'offre demande de « maîtriser Python et l'orienté objet ». Dans un module Odoo, **tout est classe** : chaque modèle (`res.partner`, `account.move`) est une classe Python, chaque champ un attribut de classe, chaque règle métier une méthode. Ce chapitre couvre la POO « de base » ; le suivant traite l'héritage, le point le plus important pour Odoo.

## Une classe, des instances

```python
class Facture:
    taux_tva = 0.20                      # attribut de CLASSE (partagé)

    def __init__(self, client, montant_ht):
        self.client = client             # attributs d'INSTANCE
        self.montant_ht = montant_ht
        self.lignes = []

    def montant_ttc(self):               # méthode d'instance
        return self.montant_ht * (1 + self.taux_tva)

f = Facture("Coop", 100)
f.montant_ttc()          # 120.0
Facture.montant_ttc(f)   # exactement la même chose
```

- `__init__` n'est pas un constructeur au sens strict : il **initialise** un objet déjà créé (par `__new__`). Il ne renvoie rien.
- `self` n'est pas un mot-clé, juste la convention pour le **premier paramètre**, qui reçoit l'instance. `f.montant_ttc()` est traduit en `Facture.montant_ttc(f)` : `f.montant_ttc` est une **méthode liée** (*bound method*).
- Les attributs sont dynamiques : on peut en ajouter à une instance à tout moment (`f.note = "..."`). Ils sont stockés dans `f.__dict__`.

## Attributs de classe et d'instance

Lire `self.taux_tva` cherche d'abord dans l'instance, puis dans la classe (puis les classes parentes). **Écrire** `self.taux_tva = 0.1` crée un attribut d'instance qui **masque** celui de la classe, sans modifier la classe.

Le piège : un attribut de classe **mutable** est partagé par toutes les instances.

```python
class Panier:
    articles = []                 # ❌ une seule liste pour tous les paniers
    def ajouter(self, a):
        self.articles.append(a)   # modifie la liste de la classe

class Panier:
    def __init__(self):
        self.articles = []        # ✅ une liste par instance
```

Dans Odoo, les champs sont déclarés comme attributs de classe (`name = fields.Char()`), mais ce ne sont pas des valeurs : ce sont des **descripteurs** que l'ORM transforme en colonnes, et la valeur réelle vit en base, par enregistrement.

## Méthodes de classe et méthodes statiques

```python
class Periode:
    def __init__(self, debut, fin):
        self.debut, self.fin = debut, fin

    @classmethod
    def mois(cls, annee, mois):          # reçoit la CLASSE : constructeur alternatif
        debut = date(annee, mois, 1)
        return cls(debut, debut + relativedelta(months=1, days=-1))

    @staticmethod
    def est_bissextile(annee):           # ne reçoit ni instance ni classe
        return annee % 4 == 0 and (annee % 100 != 0 or annee % 400 == 0)
```

`cls` respecte l'héritage : `SousPeriode.mois(...)` renvoie une `SousPeriode`. Une `staticmethod` est une simple fonction rangée dans la classe pour des raisons d'organisation.

Le décorateur Odoo `@api.model` joue un rôle voisin de `classmethod` : la méthode ne dépend pas du contenu du recordset `self` (souvent vide), seulement du modèle.

## Propriétés

`@property` transforme une méthode en attribut calculé, et permet d'ajouter de la validation **sans changer l'interface** (pas de getters/setters à la Java) :

```python
class Compte:
    def __init__(self, solde=0):
        self._solde = solde

    @property
    def solde(self):
        return self._solde

    @solde.setter
    def solde(self, valeur):
        if valeur < 0:
            raise ValueError("solde négatif")
        self._solde = valeur

c = Compte()
c.solde = 50        # passe par le setter
c.solde = -1        # ValueError
```

Sans setter, la propriété est en **lecture seule** (`AttributeError` à l'affectation).

## Encapsulation : des conventions

Python n'a pas de `private` :

- `_nom` : « interne, n'y touche pas » (convention respectée par tous, y compris Odoo : `_compute_total`, `_check_dates`, `_name`, `_inherit`). Dans Odoo, une méthode qui commence par `_` n'est en plus **pas appelable via RPC** depuis l'extérieur.
- `__nom` (deux soulignés, sans soulignés finaux) : **name mangling**, renommé en `_Classe__nom` pour éviter les collisions dans les sous-classes. Rarement utile.
- `__nom__` : méthodes spéciales (*dunder*), réservées au langage.

## Méthodes spéciales essentielles

```python
class Montant:
    def __init__(self, valeur, devise="EUR"):
        self.valeur, self.devise = valeur, devise

    def __repr__(self):                  # pour les devs : repr(), console, débogueur
        return f"Montant({self.valeur!r}, {self.devise!r})"

    def __str__(self):                   # pour l'affichage : str(), print, f-string
        return f"{self.valeur:.2f} {self.devise}"

    def __eq__(self, autre):
        if not isinstance(autre, Montant):
            return NotImplemented        # laisse Python essayer l'autre opérande
        return (self.valeur, self.devise) == (autre.valeur, autre.devise)

    def __hash__(self):
        return hash((self.valeur, self.devise))

    def __add__(self, autre):
        if self.devise != autre.devise:
            raise ValueError("devises différentes")
        return Montant(self.valeur + autre.valeur, self.devise)
```

- Sans `__str__`, `str()` utilise `__repr__`. Les listes affichent le `repr` de leurs éléments.
- Définir `__eq__` **sans** `__hash__` rend la classe non hashable (`__hash__` est mis à `None`) : des objets égaux doivent avoir le même hash.
- Autres familles : `__len__`, `__getitem__`, `__iter__`, `__contains__` (conteneurs), `__enter__`/`__exit__` (context managers), `__call__` (objet appelable), `__lt__` et compagnie (comparaisons, ou `functools.total_ordering`).

Un recordset Odoo est un excellent exemple : il implémente `__iter__`, `__len__`, `__bool__`, `__getitem__`, `__contains__`, et même `__or__`, `__and__`, `__sub__` pour combiner des ensembles d'enregistrements.

## Dataclasses

Pour une classe qui sert surtout à **porter des données**, `dataclasses` génère `__init__`, `__repr__` et `__eq__` :

```python
from dataclasses import dataclass, field

@dataclass
class Ligne:
    produit: str
    quantite: int = 1
    tags: list[str] = field(default_factory=list)   # jamais tags: list = []

@dataclass(frozen=True)            # immuable, donc hashable
class Point:
    x: float
    y: float
```

Les annotations sont **obligatoires** (c'est ainsi que la dataclass trouve ses champs) mais ne sont **pas vérifiées** à l'exécution. `@dataclass(order=True)` ajoute les comparaisons, `slots=True` réduit la mémoire.

## `__slots__` (pour la culture)

`__slots__ = ("x", "y")` remplace le `__dict__` d'instance par des emplacements fixes : moins de mémoire, accès un peu plus rapide, mais plus d'attributs ajoutés à la volée.

<!-- QUIZ -->

### Que représente `self` dans une méthode ?
- [ ] Un mot-clé réservé qui désigne la classe
- [x] Le premier paramètre de la méthode, qui reçoit l'instance sur laquelle elle est appelée
- [ ] Une variable globale
- [ ] Le module courant
> `obj.methode(x)` est traduit en `Classe.methode(obj, x)`. `self` est une convention de nommage, pas un mot-clé.
[doc]: Python — Tutoriel, objets méthode | https://docs.python.org/fr/3/tutorial/classes.html#method-objects
[niveau]: facile

### Quel est le rôle de `__init__` ?
- [ ] Créer l'objet en mémoire et le renvoyer
- [x] Initialiser l'instance qui vient d'être créée (affecter ses attributs)
- [ ] Détruire l'objet
- [ ] Déclarer les méthodes de la classe
> L'objet est créé par `__new__`, puis `__init__` l'initialise. `__init__` doit renvoyer `None`.
[doc]: Python — Modèle de données, object.__init__ | https://docs.python.org/fr/3/reference/datamodel.html#object.__init__
[niveau]: facile

### Qu'affiche ce code ?
```python
class Panier:
    articles = []
    def ajouter(self, a):
        self.articles.append(a)

p1, p2 = Panier(), Panier()
p1.ajouter("pomme")
print(p2.articles)
```
- [ ] `[]`
- [x] `['pomme']`
- [ ] `AttributeError`
- [ ] `None`
> `articles` est un attribut **de classe**, partagé par toutes les instances. `append` modifie cette liste unique. Il faut créer la liste dans `__init__`.
[doc]: Python — Tutoriel, variables de classe et d'instance | https://docs.python.org/fr/3/tutorial/classes.html#class-and-instance-variables
[niveau]: facile

### Qu'affiche ce code ?
```python
class C:
    n = 0

c = C()
c.n = 5
print(C.n, c.n)
```
- [ ] `5 5`
- [x] `0 5`
- [ ] `0 0`
- [ ] `AttributeError`
> Affecter `c.n` crée un attribut d'**instance** qui masque l'attribut de classe ; `C.n` n'est pas modifié. La lecture cherche d'abord dans l'instance, puis dans la classe.
[doc]: Python — Tutoriel, variables de classe et d'instance | https://docs.python.org/fr/3/tutorial/classes.html#class-and-instance-variables
[niveau]: facile

### Quelle différence entre `__repr__` et `__str__` ?
- [ ] Aucune, ce sont des alias
- [x] `__repr__` vise les développeurs (console, débogage, sans ambiguïté), `__str__` l'affichage lisible ; sans `__str__`, Python utilise `__repr__`
- [ ] `__str__` est appelé par la console, `__repr__` par `print`
- [ ] `__repr__` n'existe qu'en Python 2
> Les conteneurs (listes, dicts) affichent le `repr` de leurs éléments. Bonne pratique : un `__repr__` qui ressemble à l'appel du constructeur.
[doc]: Python — Modèle de données, object.__repr__ | https://docs.python.org/fr/3/reference/datamodel.html#object.__repr__
[niveau]: facile

### Que génère automatiquement `@dataclass` ? (plusieurs réponses)
- [x] `__init__`
- [x] `__repr__`
- [x] `__eq__`
- [ ] Une validation des types à l'exécution
> Par défaut : `__init__`, `__repr__`, `__eq__`. Les annotations servent à lister les champs mais ne sont **pas vérifiées** : `Ligne(quantite="trois")` passe sans erreur.
[doc]: Python — Module dataclasses | https://docs.python.org/fr/3/library/dataclasses.html
[niveau]: facile

### Que se passe-t-il ici ?
```python
class T:
    @property
    def x(self):
        return 1

T().x = 2
```
- [ ] `x` vaut désormais 2
- [x] `AttributeError` : la propriété n'a pas de setter
- [ ] `TypeError`
- [ ] Rien, l'affectation est ignorée
> Une `property` sans `@x.setter` est en lecture seule.
[doc]: Python — Fonctions natives, property | https://docs.python.org/fr/3/library/functions.html#property

### Pourquoi utiliser `@classmethod` pour un constructeur alternatif plutôt que `@staticmethod` ?
- [ ] C'est plus rapide
- [x] Parce que `cls` reçoit la classe réellement appelée : une sous-classe obtient une instance de la sous-classe
- [ ] Parce que `staticmethod` ne peut pas renvoyer d'objet
- [ ] Parce que `classmethod` est appelée sans parenthèses
> Avec `return Periode(...)` codé en dur dans une `staticmethod`, `SousPeriode.mois()` renverrait une `Periode`. `cls(...)` respecte l'héritage (exemple natif : `dict.fromkeys`).
[doc]: Python — Fonctions natives, classmethod | https://docs.python.org/fr/3/library/functions.html#classmethod

### Que fait Python avec un attribut nommé `self.__secret` dans la classe `S` ?
- [ ] Il le rend privé et inaccessible
- [x] Il le renomme en `_S__secret` (name mangling) pour éviter les collisions avec les sous-classes
- [ ] Il lève une `SyntaxError`
- [ ] Rien de particulier
> Le name mangling n'est pas une sécurité : `s._S__secret` reste accessible. La convention courante pour « interne » est un seul `_`.
[doc]: Python — Tutoriel, variables privées | https://docs.python.org/fr/3/tutorial/classes.html#private-variables

### Que se passe-t-il si une classe définit `__eq__` mais pas `__hash__` ?
- [ ] Le hash par défaut (basé sur l'identité) est conservé
- [x] La classe devient non hashable : ses instances ne peuvent plus être clés de dict ni éléments de set
- [ ] Python génère un `__hash__` à partir de `__eq__`
- [ ] `SyntaxError`
> Python met `__hash__ = None`, car des objets égaux doivent avoir le même hash. Il faut définir un `__hash__` cohérent (sur les mêmes champs, immuables) ou utiliser `@dataclass(frozen=True)`.
[doc]: Python — Modèle de données, object.__hash__ | https://docs.python.org/fr/3/reference/datamodel.html#object.__hash__
[niveau]: avancé

### Pourquoi renvoyer `NotImplemented` dans `__eq__` quand l'autre objet n'est pas du bon type ?
- [ ] Pour lever une exception
- [x] Pour laisser Python essayer la méthode réfléchie de l'autre opérande, puis retomber sur la comparaison par identité
- [ ] Parce que `False` est interdit dans `__eq__`
- [ ] Pour que la comparaison soit toujours vraie
> `NotImplemented` est une valeur spéciale (pas l'exception `NotImplementedError`). Elle signale « je ne sais pas comparer », et Python tente alors `autre.__eq__(self)`.
[doc]: Python — Constantes natives, NotImplemented | https://docs.python.org/fr/3/library/constants.html#NotImplemented
[niveau]: avancé

### Quelle déclaration de dataclass est correcte pour une liste par défaut ?
- [ ] `tags: list = []`
- [x] `tags: list[str] = field(default_factory=list)`
- [ ] `tags: list = list`
- [ ] `tags = []`
> `tags: list = []` lève une `ValueError` à la définition de la classe (valeur par défaut mutable partagée). `default_factory` crée une nouvelle liste pour chaque instance. `tags = []` sans annotation n'est pas un champ du tout.
[doc]: Python — dataclasses, valeurs par défaut mutables | https://docs.python.org/fr/3/library/dataclasses.html#mutable-default-values

### Que permet `@dataclass(frozen=True)` ?
- [ ] D'empêcher l'héritage
- [x] De rendre les instances immuables (affectation interdite) et donc hashables
- [ ] De sérialiser l'objet en JSON
- [ ] D'accélérer la création d'objets
> Toute affectation lève `FrozenInstanceError`, et un `__hash__` est généré à partir des champs : les instances peuvent servir de clés.
[doc]: Python — dataclasses, instances figées | https://docs.python.org/fr/3/library/dataclasses.html#frozen-instances

### Dans Odoo, pourquoi les méthodes métier internes sont-elles nommées avec un `_` initial (`_compute_total`, `_check_dates`) ?
- [ ] C'est imposé par Python pour les méthodes privées
- [x] Par convention Python (« interne »), et parce qu'Odoo refuse d'exposer via RPC les méthodes dont le nom commence par `_`
- [ ] Pour qu'elles soient exécutées en premier
- [ ] Pour qu'elles soient automatiquement mises en cache
> Les méthodes publiques d'un modèle sont appelables depuis le client web ou par XML-RPC/JSON-RPC (`action_confirm`, `button_validate`…). Préfixer par `_` protège la logique interne.
[doc]: Odoo — Guide de codage, conventions de nommage | https://www.odoo.com/documentation/18.0/fr/contributing/development/coding_guidelines.html#symbols-and-conventions
[niveau]: intermédiaire

### Quelles méthodes spéciales un objet doit-il implémenter pour être utilisable dans `for x in obj` et `len(obj)` ? (plusieurs réponses)
- [x] `__iter__`
- [x] `__len__`
- [ ] `__call__`
- [ ] `__repr__`
> `for` appelle `iter(obj)` (donc `__iter__`, ou à défaut `__getitem__` avec des index entiers), `len()` appelle `__len__`. Un recordset Odoo implémente les deux.
[doc]: Python — Modèle de données, émulation des conteneurs | https://docs.python.org/fr/3/reference/datamodel.html#emulating-container-types

### Que renvoie `Facture.montant_ttc` (sans instance), comparé à `f.montant_ttc` ?
- [ ] Les deux sont des méthodes liées
- [x] `Facture.montant_ttc` est une simple fonction ; `f.montant_ttc` est une méthode liée à `f`
- [ ] `Facture.montant_ttc` lève une erreur
- [ ] Les deux appellent immédiatement la méthode
> Accéder à une fonction via une instance la « lie » à cette instance (mécanisme des descripteurs). On peut appeler `Facture.montant_ttc(f)` en passant l'instance à la main.
[doc]: Python — Guide des descripteurs, fonctions et méthodes | https://docs.python.org/fr/3/howto/descriptor.html#functions-and-methods
[niveau]: avancé

### Peut-on ajouter un attribut à une instance qui n'a pas été déclaré dans la classe ?
- [x] Oui, `obj.nouveau = 3` fonctionne (sauf si la classe définit `__slots__`)
- [ ] Non, `AttributeError`
- [ ] Seulement dans `__init__`
- [ ] Seulement avec `setattr`
> Les attributs d'instance vivent dans `obj.__dict__`, extensible à volonté. C'est souple, mais une faute de frappe crée silencieusement un nouvel attribut : un linter ou un type checker aide.
[doc]: Python — Tutoriel, objets instances | https://docs.python.org/fr/3/tutorial/classes.html#instance-objects
[niveau]: facile
