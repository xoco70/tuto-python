---
id: py-bases
track: python
order: 1
title: Bases, types et mutabilité
level: Débutant
summary: Noms et objets, types de base, mutable ou immuable, is vs ==, listes, tuples, dicts, sets, slicing, compréhensions et unpacking.
---

Ce premier chapitre pose le **modèle mental** de Python. Presque toutes les surprises qu'on rencontre au début (une liste modifiée « toute seule », un argument par défaut qui garde sa valeur, un `is` qui marche « parfois ») viennent d'une seule idée mal comprise : en Python, **une variable est une étiquette collée sur un objet**, pas une boîte qui contient une valeur.

## Noms et objets

Tout est objet en Python : un entier, une fonction, une classe, un module. Chaque objet a une **identité** (`id(x)`), un **type** (`type(x)`) et une **valeur**.

Une affectation ne copie rien : elle **lie un nom** à un objet.

```python
a = [1, 2, 3]
b = a            # b et a désignent LE MÊME objet liste
b.append(4)
print(a)         # [1, 2, 3, 4]
```

Python est **dynamiquement** typé (le type est porté par l'objet, pas par le nom) mais **fortement** typé : `"1" + 1` lève une `TypeError`, il n'y a pas de conversion implicite comme en JavaScript.

## Mutable ou immuable

| Immuables | Mutables |
| --- | --- |
| `int`, `float`, `bool`, `str`, `bytes`, `tuple`, `frozenset`, `None` | `list`, `dict`, `set`, `bytearray`, la plupart des objets de tes classes |

Un objet immuable ne peut pas changer : `s.upper()` **renvoie une nouvelle chaîne**. Un objet mutable peut être modifié **en place**, et tous les noms qui le désignent voient le changement.

```python
x = 10
y = x
x += 1           # crée un NOUVEL int 11 et relie x ; y vaut toujours 10

l1 = [1]
l2 = l1
l1 += [2]        # list.__iadd__ modifie en place : l2 vaut aussi [1, 2]
```

Piège classique : un tuple est immuable, mais il peut **contenir** des objets mutables.

```python
t = (1, [2])
t[1].append(3)   # ✅ autorisé : on modifie la liste, pas le tuple
```

### Copies

- `list(l)`, `l[:]`, `l.copy()`, `copy.copy(l)` : copie **superficielle** (nouveau conteneur, mêmes éléments).
- `copy.deepcopy(l)` : copie **profonde** (récursive).

```python
grille = [[0] * 3] * 3     # ❌ 3 références vers LA MÊME ligne
grille = [[0] * 3 for _ in range(3)]   # ✅ 3 lignes distinctes
```

## `is` ou `==`

- `==` compare les **valeurs** (appelle `__eq__`).
- `is` compare les **identités** (même objet en mémoire).

On utilise `is` presque uniquement avec les singletons : `x is None`, `x is not None`. Ne compare jamais des nombres ou des chaînes avec `is` : CPython met en cache les petits entiers (-5 à 256) et certaines chaînes, donc `is` « marche parfois », ce qui est pire que de ne jamais marcher.

## Types numériques et booléens

```python
7 / 2      # 3.5   division réelle (toujours un float)
7 // 2     # 3     division entière (arrondie vers -∞ : -7 // 2 == -4)
7 % 3      # 1     modulo (du signe du diviseur : -7 % 3 == 2)
2 ** 100   # entier exact : les int n'ont pas de taille maximale
0.1 + 0.2 == 0.3   # False : flottants IEEE 754 → math.isclose ou decimal.Decimal
round(2.5) # 2     arrondi bancaire (au pair le plus proche)
```

Pour de l'argent (et donc de la **comptabilité**, ce qui compte chez un utilisateur d'Odoo), on n'utilise jamais `float` pour des calculs exacts : `decimal.Decimal`, ou les fonctions d'arrondi par devise du framework.

`bool` est une sous-classe de `int` (`True + True == 2`). Sont **faux** (*falsy*) : `None`, `False`, `0`, `0.0`, `''`, `[]`, `{}`, `set()`, `()`. Tout le reste est vrai, y compris `'0'` et `[0]`.

Les comparaisons s'enchaînent : `0 < x < 10` signifie `0 < x and x < 10`.

## Chaînes

```python
nom = "Ada"
f"Bonjour {nom} !"         # f-string
f"{3.14159:.2f}"           # '3.14'
f"{42:05d}"                # '00042'
f"{nom=}"                  # "nom='Ada'" (pratique pour déboguer)
", ".join(["a", "b"])      # 'a, b'  (join est une méthode de la chaîne séparatrice)
"a,b,,c".split(",")        # ['a', 'b', '', 'c']
```

Les chaînes sont des séquences de caractères Unicode ; `bytes` est la version binaire. On encode (`str → bytes`) et on décode (`bytes → str`) explicitement, en général en UTF-8.

## Les conteneurs

```python
l = [3, 1, 2]           # list : ordonnée, mutable
t = (3, 1, 2)           # tuple : ordonné, immuable (une virgule fait le tuple : (1,) )
d = {"a": 1, "b": 2}    # dict : clé → valeur, ordre d'insertion conservé
s = {1, 2, 3}           # set : éléments uniques, non ordonné ; {} est un dict vide !
```

- `l.sort()` trie **en place** et renvoie `None` ; `sorted(l)` renvoie une **nouvelle** liste.
- `d["x"]` lève `KeyError` si la clé manque ; `d.get("x", défaut)` non.
- Les clés de dict et les éléments de set doivent être **hashables** (immuables, en pratique) : une liste ne peut pas être une clé, un tuple d'immuables oui.
- `d1 | d2` fusionne deux dicts (la valeur de droite gagne) ; `s1 & s2`, `s1 | s2`, `s1 - s2` pour les ensembles.
- Tester l'appartenance (`x in s`) est en O(1) pour un set ou un dict, en O(n) pour une liste.

### Slicing

`seq[début:fin:pas]`, fin **exclue**, indices négatifs comptés depuis la fin.

```python
x = [1, 2, 3, 4, 5]
x[1:3]    # [2, 3]
x[-2:]    # [4, 5]
x[::-1]   # [5, 4, 3, 2, 1]
x[10:]    # []  (un slice hors bornes ne lève pas d'erreur, un index oui)
```

## Compréhensions et unpacking

```python
carres = [n * n for n in range(10) if n % 2 == 0]
index = {p.id: p for p in produits}          # dict comprehension
uniques = {mot.lower() for mot in mots}      # set comprehension
total = sum(l.prix for l in lignes)          # expression génératrice (pas de liste intermédiaire)

a, b = b, a                 # échange sans variable temporaire
premier, *reste = [1, 2, 3] # premier = 1, reste = [2, 3]
for i, nom in enumerate(noms, start=1): ...
for nom, age in zip(noms, ages): ...
```

## Contrôle de flux utile

```python
if (n := len(donnees)) > 100:   # opérateur morse : affecte ET renvoie
    print(f"{n} éléments")

match commande:                 # filtrage structurel (Python 3.10+)
    case {"action": "creer", "nom": nom}:
        creer(nom)
    case ["supprimer", *ids]:
        supprimer(ids)
    case _:
        raise ValueError(commande)
```

Le bloc `else` d'une boucle `for`/`while` s'exécute si la boucle **n'a pas été interrompue par `break`**.

## Style

Python impose l'indentation (4 espaces, par convention **PEP 8**). Les noms de variables et fonctions sont en `snake_case`, les classes en `PascalCase`, les constantes en `MAJUSCULES`. Un formateur/linter comme **Ruff** applique tout ça automatiquement ; l'OCA impose aussi ses propres règles via `pre-commit` (voir le parcours OCA).

<!-- QUIZ -->

### Qu'affiche ce code ?
```python
a = [1, 2, 3]
b = a
b.append(4)
print(a)
```
- [ ] `[1, 2, 3]`
- [x] `[1, 2, 3, 4]`
- [ ] Une erreur
- [ ] `[4]`
> `b = a` ne copie pas la liste : les deux noms désignent le même objet. Modifier l'objet via `b` est visible via `a`. Pour une copie : `b = a.copy()` ou `b = list(a)`.
[doc]: Python — FAQ : pourquoi modifier y a-t-il aussi modifié x ? | https://docs.python.org/fr/3/faq/programming.html#why-did-changing-list-y-also-change-list-x
[niveau]: facile

### Que vaut `"1" + 1` en Python ?
- [ ] `"11"`
- [ ] `2`
- [x] Une `TypeError` est levée
- [ ] `None`
> Python est **fortement** typé : il ne convertit pas implicitement une chaîne en nombre ou l'inverse. Il faut écrire `int("1") + 1` ou `"1" + str(1)`.
[doc]: Python — Types natifs | https://docs.python.org/fr/3/library/stdtypes.html
[niveau]: facile

### Lesquels de ces types sont immuables ? (plusieurs réponses)
- [x] `tuple`
- [x] `str`
- [ ] `list`
- [ ] `dict`
- [x] `frozenset`
> `int`, `float`, `bool`, `str`, `bytes`, `tuple`, `frozenset` sont immuables. `list`, `dict`, `set` sont mutables.
[doc]: Python — Modèle de données : objets, valeurs et types | https://docs.python.org/fr/3/reference/datamodel.html#objects-values-and-types
[niveau]: facile

### Comment tester qu'une variable vaut `None` ?
- [ ] `if x == None:`
- [x] `if x is None:`
- [ ] `if not x:`
- [ ] `if x === None:`
> `None` est un singleton : on teste l'identité avec `is`. `== None` fonctionne souvent mais peut être faussé par un `__eq__` personnalisé, et `not x` est aussi vrai pour `0`, `''` ou `[]`. PEP 8 recommande `is None`.
[doc]: PEP 8 — Programming Recommendations (EN) | https://peps.python.org/pep-0008/#programming-recommendations
[niveau]: facile

### Que vaut `7 // 2` ?
- [ ] `3.5`
- [x] `3`
- [ ] `4`
- [ ] `1`
> `//` est la division entière (arrondie vers moins l'infini). `/` donne toujours un `float` (`3.5`) et `%` le reste (`1`).
[doc]: Python — Opérations numériques | https://docs.python.org/fr/3/library/stdtypes.html#numeric-types-int-float-complex
[niveau]: facile

### Quelles valeurs sont évaluées comme fausses dans un `if` ? (plusieurs réponses)
- [x] `[]`
- [x] `0.0`
- [ ] `'0'`
- [x] `None`
- [ ] `[0]`
> Sont faux : `None`, `False`, les zéros numériques et les conteneurs vides. `'0'` est une chaîne non vide et `[0]` une liste d'un élément : ils sont vrais.
[doc]: Python — Test de valeur de vérité | https://docs.python.org/fr/3/library/stdtypes.html#truth-value-testing
[niveau]: facile

### Que renvoie `[3, 1, 2].sort()` ?
- [ ] `[1, 2, 3]`
- [x] `None`
- [ ] `[3, 2, 1]`
- [ ] Une erreur
> `list.sort()` trie **en place** et renvoie `None` (convention Python pour les méthodes qui modifient l'objet). `sorted(...)` renvoie une nouvelle liste triée.
[doc]: Python — Guide pour le tri | https://docs.python.org/fr/3/howto/sorting.html
[niveau]: facile

### Que vaut `x[-2:]` si `x = [1, 2, 3, 4, 5]` ?
- [ ] `[1, 2]`
- [x] `[4, 5]`
- [ ] `[4]`
- [ ] `[3, 4, 5]`
> Un indice négatif compte depuis la fin ; `-2:` prend les deux derniers éléments.
[doc]: Python — Tutoriel, les listes | https://docs.python.org/fr/3/tutorial/introduction.html#lists
[niveau]: facile

### Qu'affiche ce code ?
```python
m = [[0] * 2] * 2
m[0][0] = 1
print(m)
```
- [ ] `[[1, 0], [0, 0]]`
- [x] `[[1, 0], [1, 0]]`
- [ ] `[[1, 1], [0, 0]]`
- [ ] Une erreur
> `[ligne] * 2` répète **la référence** vers la même liste intérieure. Les deux lignes sont le même objet. Pour des lignes indépendantes : `[[0] * 2 for _ in range(2)]`.
[doc]: Python — FAQ : comment créer une liste multidimensionnelle ? | https://docs.python.org/fr/3/faq/programming.html#how-do-i-create-a-multidimensional-list

### Que se passe-t-il ?
```python
t = (1, [2])
t[1].append(3)
```
- [ ] `TypeError` : un tuple est immuable
- [x] Ça fonctionne : `t` vaut `(1, [2, 3])`
- [ ] Ça crée un nouveau tuple
- [ ] `AttributeError`
> Le tuple est immuable (on ne peut pas remplacer `t[1]`), mais la liste qu'il contient reste mutable. Le tuple « contient » une référence, et cette référence ne change pas.
[doc]: Python — Modèle de données, conteneurs immuables | https://docs.python.org/fr/3/reference/datamodel.html#objects-values-and-types

### Pourquoi `0.1 + 0.2 == 0.3` vaut-il `False`, et que faire pour des montants ?
- [ ] C'est un bug de CPython ; il suffit d'utiliser `round`
- [x] Les `float` sont binaires (IEEE 754) et ne représentent pas exactement 0,1 ; pour de l'argent on utilise `decimal.Decimal` ou un arrondi par devise
- [ ] Il faut écrire `0.1 + 0.2 is 0.3`
- [ ] Python arrondit au centième par défaut
> 0,1 n'a pas de représentation binaire finie. Pour comparer des flottants : `math.isclose`. Pour de la comptabilité : `Decimal`, ou dans Odoo les outils d'arrondi de la devise (`currency.round`, `float_compare`).
[doc]: Python — Arithmétique en nombres à virgule flottante | https://docs.python.org/fr/3/tutorial/floatingpoint.html

### Pourquoi `x is 1000` est-il une mauvaise idée, même si `x is 5` semble fonctionner ?
- [ ] `is` ne fonctionne pas avec les entiers
- [x] `is` compare l'identité ; CPython met en cache les petits entiers (-5 à 256), donc le résultat dépend d'un détail d'implémentation
- [ ] `is` convertit en chaîne
- [ ] C'est plus lent que `==`
> Deux entiers égaux ne sont pas forcément le même objet. Python 3.8+ affiche même un `SyntaxWarning` pour `is` avec un littéral. Pour comparer des valeurs : `==`.
[doc]: Python — Comparaisons d'identité | https://docs.python.org/fr/3/reference/expressions.html#is-not

### Que donnent ces lignes ?
```python
premier, *reste = [1, 2, 3, 4]
print(premier, reste)
```
- [ ] `1 (2, 3, 4)`
- [x] `1 [2, 3, 4]`
- [ ] `[1] [2, 3, 4]`
- [ ] Une erreur
> L'unpacking étoilé capture « le reste » dans une **liste**, quelle que soit la séquence d'origine.
[doc]: PEP 3132 — Extended Iterable Unpacking (EN) | https://peps.python.org/pep-3132/

### Lequel de ces objets ne peut pas être une clé de dictionnaire ?
- [ ] `(1, 2)`
- [ ] `"code"`
- [x] `[1, 2]`
- [ ] `frozenset({1})`
> Une clé doit être **hashable**, et son hash ne doit pas changer : une liste, mutable, ne l'est pas. Un tuple d'éléments hashables l'est.
[doc]: Python — Glossaire : hachable | https://docs.python.org/fr/3/glossary.html#term-hashable

### Que crée `{}` ?
- [ ] Un set vide
- [x] Un dict vide
- [ ] Un tuple vide
- [ ] Une erreur de syntaxe
> `{}` est un dictionnaire vide, pour des raisons historiques. Un ensemble vide s'écrit `set()`.
[doc]: Python — Tutoriel, ensembles | https://docs.python.org/fr/3/tutorial/datastructures.html#sets

### Quelle est la complexité moyenne de `x in conteneur` ?
- [x] O(1) pour un `set` ou un `dict`
- [ ] O(1) pour une `list`
- [x] O(n) pour une `list`
- [ ] O(log n) pour un `set`
> Les sets et dicts sont des tables de hachage. Sur une liste, `in` parcourt les éléments un par un : à éviter dans une boucle sur de gros volumes.
[doc]: Python Wiki — TimeComplexity (EN) | https://wiki.python.org/moin/TimeComplexity

### Quand le `else` d'une boucle `for` s'exécute-t-il ?
- [ ] Quand la liste est vide uniquement
- [x] Quand la boucle se termine sans avoir rencontré de `break`
- [ ] Quand une exception est levée
- [ ] Jamais, c'est une erreur de syntaxe
> Typique pour une recherche : `for ... : if trouvé: break` puis `else: print("pas trouvé")`. Une liste vide exécute aussi le `else` (aucun `break`).
[doc]: Python — Tutoriel, break, continue et else | https://docs.python.org/fr/3/tutorial/controlflow.html#break-and-continue-statements-and-else-clauses-on-loops

### Que fait l'opérateur `:=` ?
```python
if (n := len(donnees)) > 100:
    print(n)
```
- [ ] Une comparaison stricte
- [x] Il affecte `len(donnees)` à `n` et renvoie cette valeur dans l'expression
- [ ] Il déclare une constante
- [ ] Il crée une variable locale au `if`
> L'expression d'affectation (« opérateur morse », Python 3.8+) évite de calculer deux fois la même valeur. `n` reste disponible après le `if`.
[doc]: Python — Expressions d'affectation | https://docs.python.org/fr/3/reference/expressions.html#assignment-expressions

### Qu'affiche ce code ?
```python
import copy
o = [[1], [2]]
c = copy.copy(o)
c[0].append(9)
print(o)
```
- [ ] `[[1], [2]]`
- [x] `[[1, 9], [2]]`
- [ ] `[[1], [2], 9]`
- [ ] Une erreur
> `copy.copy` est une copie **superficielle** : nouvelle liste extérieure, mais mêmes listes intérieures. `copy.deepcopy` copierait aussi les sous-listes.
[doc]: Python — Module copy | https://docs.python.org/fr/3/library/copy.html
[niveau]: avancé

### Que capture ce `match` pour `commande = ["supprimer", 3, 7]` ?
```python
match commande:
    case {"action": action}:
        print("dict", action)
    case ["supprimer", *ids]:
        print("ids", ids)
    case _:
        print("autre")
```
- [ ] `dict supprimer`
- [x] `ids [3, 7]`
- [ ] `autre`
- [ ] Une `SyntaxError`
> Le filtrage structurel teste la **forme** : le premier motif attend un mapping, le deuxième une séquence commençant par `"supprimer"` et capture le reste dans `ids`.
[doc]: Python — Tutoriel, l'instruction match | https://docs.python.org/fr/3/tutorial/controlflow.html#match-statements
[niveau]: avancé

### Que vaut `{"a": 1, "b": 2} | {"b": 3}` (Python 3.9+) ?
- [ ] `{"a": 1, "b": 2}`
- [x] `{"a": 1, "b": 3}`
- [ ] `TypeError`
- [ ] `{"b": 3}`
> L'opérateur `|` fusionne deux dicts dans un nouveau dict ; en cas de clé commune, la valeur de droite gagne. `|=` fait la même chose en place.
[doc]: PEP 584 — Add Union Operators To dict (EN) | https://peps.python.org/pep-0584/
