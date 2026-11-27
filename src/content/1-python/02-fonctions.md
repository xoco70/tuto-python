---
id: py-fonctions
track: python
order: 2
title: Fonctions, portée et décorateurs
level: Débutant
summary: Paramètres (défauts, *args, **kwargs, positionnels et nommés), règle LEGB, closures, nonlocal, lambda, fonctions de première classe et décorateurs.
---

Les fonctions Python sont des **objets** comme les autres : on peut les passer en argument, les renvoyer, les stocker dans un dict. C'est ce qui rend possibles les **décorateurs**, omniprésents dans Flask (`@app.route`), Django (`@login_required`) et Odoo (`@api.depends`, `@api.constrains`, `@api.model`). Comprendre comment ils marchent, c'est comprendre la moitié de la « magie » de ces frameworks.

## Définir et appeler

```python
def facturer(montant, taux_tva=0.20, *, arrondi=2):
    """Renvoie le montant TTC."""            # docstring : help(facturer) l'affiche
    return round(montant * (1 + taux_tva), arrondi)

facturer(100)                    # 120.0
facturer(100, 0.055)             # positionnel
facturer(100, arrondi=0)         # nommé
```

Une fonction sans `return` (ou avec `return` seul) renvoie `None`.

### Toutes les sortes de paramètres

```python
def f(a, b, /, c, d=4, *args, e, f=6, **kwargs): ...
```

| Syntaxe | Signification |
| --- | --- |
| avant `/` | **positionnels uniquement** (`f(a=1)` interdit) |
| `d=4` | valeur par défaut |
| `*args` | arguments positionnels supplémentaires, reçus en **tuple** |
| après `*` ou `*args` | **nommés uniquement** (*keyword-only*) |
| `**kwargs` | arguments nommés supplémentaires, reçus en **dict** |

À l'appel, `*` et `**` font l'inverse : ils **dépaquettent** une séquence ou un dict.

```python
valeurs = {"montant": 100, "taux_tva": 0.1}
facturer(**valeurs)
```

Odoo utilise ce motif en permanence : `def write(self, vals)`, `super().create(vals_list)`, `self.with_context(**ctx)`.

### Le piège de la valeur par défaut mutable

La valeur par défaut est évaluée **une seule fois**, à la définition de la fonction :

```python
def ajouter(x, liste=[]):       # ❌ la même liste est partagée entre tous les appels
    liste.append(x)
    return liste

ajouter(1)   # [1]
ajouter(2)   # [1, 2]  !

def ajouter(x, liste=None):     # ✅ idiome standard
    if liste is None:
        liste = []
    liste.append(x)
    return liste
```

## Portée : la règle LEGB

Un nom est cherché dans cet ordre : **L**ocal → **E**nclosing (fonctions englobantes) → **G**lobal (module) → **B**uilt-in (`len`, `print`…).

Une affectation dans une fonction rend le nom **local à toute la fonction**, même avant la ligne d'affectation :

```python
x = 10
def f():
    print(x)    # ❌ UnboundLocalError : x est local car affecté plus bas
    x = 5
```

- `global x` : l'affectation vise la variable du module (à éviter).
- `nonlocal x` : l'affectation vise la variable de la fonction englobante.

## Closures

Une fonction interne **capture** les variables de la fonction englobante, même après que celle-ci a terminé :

```python
def compteur():
    n = 0
    def incrementer():
        nonlocal n
        n += 1
        return n
    return incrementer

c = compteur()
c(); c()      # 2
```

Piège : la capture se fait **par nom**, pas par valeur. La valeur est lue au moment de l'appel.

```python
fs = [lambda: i for i in range(3)]
[f() for f in fs]             # [2, 2, 2]
fs = [lambda i=i: i for i in range(3)]
[f() for f in fs]             # [0, 1, 2]  la valeur par défaut fige i
```

## Fonctions de première classe et lambda

```python
sorted(partenaires, key=lambda p: p.nom.lower())
max(lignes, key=lambda l: l.montant)
actions = {"creer": creer, "supprimer": supprimer}
actions[cmd](donnees)
```

`lambda` ne contient qu'**une expression**. Dès que c'est plus long, une `def` nommée est plus lisible. `map`/`filter` existent, mais une compréhension est en général plus idiomatique.

## Décorateurs

Un décorateur est une fonction qui **prend une fonction et en renvoie une autre**. La syntaxe `@` n'est que du sucre :

```python
@chronometre
def calcul(): ...
# est strictement équivalent à :
calcul = chronometre(calcul)
```

Un décorateur complet :

```python
import functools, time

def chronometre(fn):
    @functools.wraps(fn)                 # conserve __name__, __doc__… de fn
    def wrapper(*args, **kwargs):        # accepte n'importe quelle signature
        debut = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:
            print(f"{fn.__name__} : {time.perf_counter() - debut:.3f} s")
    return wrapper
```

Le décorateur s'exécute **à la définition** de la fonction (à l'import du module), le `wrapper` à **chaque appel**.

### Décorateur avec paramètres

`@repeter(3)` : `repeter(3)` est d'abord appelé et doit **renvoyer un décorateur**. Il y a donc trois niveaux de fonctions.

```python
def repeter(n):
    def decorateur(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            return [fn(*args, **kwargs) for _ in range(n)]
        return wrapper
    return decorateur
```

C'est exactement la forme de `@app.route("/")` (Flask) ou `@api.depends("line_ids.amount")` (Odoo). Dans Odoo, ces décorateurs ne « transforment » pas vraiment la fonction : ils y **attachent des métadonnées** (`fn._depends = (...)`) que le framework lit ensuite pour construire le modèle.

Plusieurs décorateurs s'appliquent **de bas en haut** : `@a` `@b` `def f` donne `a(b(f))`.

### Décorateurs utiles de la bibliothèque standard

- `functools.cache` / `functools.lru_cache(maxsize=…)` : mémoïsation.
- `functools.wraps` : à mettre dans tout décorateur.
- `@property`, `@classmethod`, `@staticmethod` : voir le chapitre sur les classes.
- `contextlib.contextmanager` : voir le chapitre sur les générateurs.

<!-- QUIZ -->

### Que renvoie une fonction sans instruction `return` ?
- [ ] `0`
- [x] `None`
- [ ] Une erreur
- [ ] La dernière expression évaluée
> Contrairement à certains langages (Ruby, Rust), Python ne renvoie pas implicitement la dernière expression : sans `return`, la valeur est `None`.
[doc]: Python — Tutoriel, définir des fonctions | https://docs.python.org/fr/3/tutorial/controlflow.html#defining-functions
[niveau]: facile

### Dans `def f(*args, **kwargs)`, quels sont les types de `args` et `kwargs` ?
- [ ] `list` et `dict`
- [x] `tuple` et `dict`
- [ ] `tuple` et `list`
- [ ] `list` et `list`
> Les positionnels supplémentaires arrivent dans un **tuple**, les nommés supplémentaires dans un **dict**.
[doc]: Python — Tutoriel, listes d'arguments arbitraires | https://docs.python.org/fr/3/tutorial/controlflow.html#arbitrary-argument-lists
[niveau]: facile

### Qu'affiche ce code ?
```python
def ajouter(x, liste=[]):
    liste.append(x)
    return liste

ajouter(1)
print(ajouter(2))
```
- [ ] `[2]`
- [x] `[1, 2]`
- [ ] `[1]`
- [ ] Une erreur
> La valeur par défaut est créée **une fois**, à la définition de la fonction, puis partagée par tous les appels. Idiome correct : `liste=None` puis `if liste is None: liste = []`.
[doc]: Python — FAQ : pourquoi les valeurs par défaut sont-elles partagées ? | https://docs.python.org/fr/3/faq/programming.html#why-are-default-values-shared-between-objects
[niveau]: facile

### À quoi est équivalent ce code ?
```python
@log
def calcul():
    ...
```
- [ ] `calcul = log`
- [x] `calcul = log(calcul)`
- [ ] `log(calcul())`
- [ ] `calcul.log = True`
> La syntaxe `@` est du sucre : la fonction décorée est passée au décorateur, et le nom est relié à ce que celui-ci renvoie.
[doc]: Python — Glossaire : décorateur | https://docs.python.org/fr/3/glossary.html#term-decorator
[niveau]: facile

### Que signifie `lambda x: x * 2` ?
- [ ] Une variable nommée lambda
- [x] Une fonction anonyme d'une seule expression, équivalente à `def _(x): return x * 2`
- [ ] Une boucle sur x
- [ ] Un générateur
> Une `lambda` ne contient qu'une expression (pas d'instructions). On l'utilise surtout comme `key=` de `sorted`, `max`, etc.
[doc]: Python — Tutoriel, expressions lambda | https://docs.python.org/fr/3/tutorial/controlflow.html#lambda-expressions
[niveau]: facile

### Comment appeler `facturer(montant, taux_tva)` avec le dict `vals = {"montant": 100, "taux_tva": 0.2}` ?
- [ ] `facturer(vals)`
- [ ] `facturer(*vals)`
- [x] `facturer(**vals)`
- [ ] `facturer(vals.values())`
> `**` dépaquette un dict en arguments nommés. `*vals` passerait les **clés** en positionnels (`"montant"`, `"taux_tva"`).
[doc]: Python — Tutoriel, séparation des listes d'arguments | https://docs.python.org/fr/3/tutorial/controlflow.html#unpacking-argument-lists
[niveau]: facile

### Pourquoi ce code lève-t-il une `UnboundLocalError` ?
```python
x = 10
def f():
    print(x)
    x = 5
```
- [ ] Parce que `x` global est immuable
- [x] Parce que l'affectation `x = 5` rend `x` local à toute la fonction, y compris avant la ligne d'affectation
- [ ] Parce que `print` ne peut pas lire une variable globale
- [ ] Ce code ne lève pas d'erreur
> La portée est déterminée à la **compilation** de la fonction. Pour modifier la variable du module, il faudrait `global x` (à éviter) ; mieux : passer et renvoyer la valeur.
[doc]: Python — FAQ : pourquoi une UnboundLocalError ? | https://docs.python.org/fr/3/faq/programming.html#why-am-i-getting-an-unboundlocalerror-when-the-variable-has-a-value
[niveau]: intermédiaire

### Dans quel ordre Python cherche-t-il un nom ?
- [ ] Global, Local, Built-in
- [x] Local, fonctions englobantes, Global, Built-in
- [ ] Built-in, Global, Local
- [ ] Local, Built-in, Global
> C'est la règle LEGB. Conséquence : une variable de module nommée `list` ou `id` **masque** la fonction native.
[doc]: Python — Modèle d'exécution, résolution des noms | https://docs.python.org/fr/3/reference/executionmodel.html#resolution-of-names

### Qu'affiche ce code ?
```python
fs = [lambda: i for i in range(3)]
print([f() for f in fs])
```
- [ ] `[0, 1, 2]`
- [x] `[2, 2, 2]`
- [ ] `[0, 0, 0]`
- [ ] Une `NameError`
> Les closures capturent la **variable**, pas sa valeur : à l'appel, `i` vaut 2. Pour figer la valeur : `lambda i=i: i`.
[doc]: Python — FAQ : lambdas dans une boucle | https://docs.python.org/fr/3/faq/programming.html#why-do-lambdas-defined-in-a-loop-with-different-values-all-return-the-same-result
[niveau]: avancé

### Que permet le mot-clé `nonlocal` ?
- [ ] Déclarer une variable globale
- [x] Réaffecter une variable d'une fonction englobante depuis une fonction interne
- [ ] Empêcher une variable d'être capturée
- [ ] Créer une constante
> Sans `nonlocal`, `n += 1` dans la fonction interne créerait une variable locale (et lèverait `UnboundLocalError`). Lire la variable englobante ne nécessite pas `nonlocal`, la réaffecter si.
[doc]: Python — L'instruction nonlocal | https://docs.python.org/fr/3/reference/simple_stmts.html#the-nonlocal-statement

### Avec `def k(a, /, b, *, c)`, quels appels sont valides ? (plusieurs réponses)
- [x] `k(1, 2, c=3)`
- [x] `k(1, b=2, c=3)`
- [ ] `k(a=1, b=2, c=3)`
- [ ] `k(1, 2, 3)`
> `a` est positionnel uniquement (avant `/`), `c` nommé uniquement (après `*`), `b` accepte les deux formes.
[doc]: Python — Tutoriel, paramètres spéciaux | https://docs.python.org/fr/3/tutorial/controlflow.html#special-parameters

### Pourquoi utiliser `functools.wraps` dans un décorateur ?
- [ ] Pour rendre le décorateur plus rapide
- [x] Pour que la fonction renvoyée garde le `__name__`, la docstring et les métadonnées de la fonction d'origine
- [ ] Pour pouvoir décorer des classes
- [ ] C'est obligatoire, sinon `SyntaxError`
> Sans `wraps`, `calcul.__name__` vaudrait `"wrapper"` : logs, débogage, `help()` et certains frameworks (Flask nomme ses routes d'après la fonction) en pâtissent.
[doc]: Python — functools.wraps | https://docs.python.org/fr/3/library/functools.html#functools.wraps

### Combien de niveaux de fonctions imbriquées faut-il pour écrire un décorateur paramétré comme `@repeter(3)` ?
- [ ] Un
- [ ] Deux
- [x] Trois : la fabrique qui reçoit `3`, le décorateur qui reçoit la fonction, le wrapper qui reçoit les arguments d'appel
- [ ] Quatre
> `repeter(3)` est appelé d'abord et doit renvoyer un décorateur. C'est la forme de `@app.route("/")` ou `@api.depends("amount")`.
[doc]: Python — Définitions de fonctions et décorateurs | https://docs.python.org/fr/3/reference/compound_stmts.html#function-definitions

### Qu'affiche ce script ?
```python
def deco(fn):
    print("deco")
    return fn

@deco
def f():
    print("appel")

print("fin")
```
- [ ] `appel` puis `fin`
- [x] `deco` puis `fin`
- [ ] `fin` seulement
- [ ] `deco`, `appel`, `fin`
> Le décorateur s'exécute **à la définition** de la fonction (donc à l'import du module). `f` n'est jamais appelée ici. C'est pourquoi Odoo ou Flask peuvent enregistrer tes méthodes ou routes dès le chargement du module.
[doc]: Python — Définitions de fonctions | https://docs.python.org/fr/3/reference/compound_stmts.html#function-definitions

### Dans quel ordre s'appliquent des décorateurs empilés ?
```python
@a
@b
def f(): ...
```
- [x] `f = a(b(f))` : du plus proche de la fonction au plus éloigné
- [ ] `f = b(a(f))`
- [ ] Ils sont appliqués en parallèle
- [ ] Seul le premier est appliqué
> Le décorateur le plus bas est appliqué en premier. Exemple Flask : `@app.route` doit être **au-dessus** de `@login_required` pour que la route enregistrée soit la version protégée.
[doc]: Python — Définitions de fonctions (décorateurs multiples) | https://docs.python.org/fr/3/reference/compound_stmts.html#function-definitions

### Que fait `functools.cache` ?
```python
@functools.cache
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
```
- [ ] Il met le résultat en cache sur disque
- [x] Il mémorise le résultat pour chaque combinaison d'arguments : `fib(80)` devient instantané
- [ ] Il rend la fonction asynchrone
- [ ] Il empêche la récursion
> Les arguments doivent être hashables. Attention sur une méthode : le cache garde une référence vers `self` (fuite mémoire possible) et ne voit pas les changements d'état de l'objet.
[doc]: Python — functools.cache | https://docs.python.org/fr/3/library/functools.html#functools.cache
[niveau]: intermédiaire

### Dans Odoo, que fait concrètement `@api.depends("line_ids.amount")` sur une méthode ?
- [ ] Il exécute la méthode à chaque modification d'une ligne, en tâche de fond
- [x] Il attache à la méthode la liste de ses dépendances, que l'ORM lit pour savoir quand recalculer le champ calculé
- [ ] Il importe le modèle `line_ids`
- [ ] Il crée une contrainte SQL
> Beaucoup de décorateurs de framework se contentent d'**annoter** la fonction (attribut ajouté) puis de la renvoyer. C'est l'ORM qui, en construisant le modèle, lit ces annotations.
[doc]: Odoo — ORM, décorateurs de méthodes | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#method-decorators
[niveau]: avancé

### Quelle écriture est la plus idiomatique pour obtenir les noms en majuscules ?
- [ ] `list(map(lambda n: n.upper(), noms))`
- [x] `[n.upper() for n in noms]`
- [ ] `for i in range(len(noms)): noms[i] = noms[i].upper()`
- [ ] `noms.upper()`
> La compréhension de liste est la forme recommandée, plus lisible que `map` + `lambda`. La boucle par index modifie la liste en place et n'est pas idiomatique.
[doc]: Python — Tutoriel, compréhensions de listes | https://docs.python.org/fr/3/tutorial/datastructures.html#list-comprehensions
[niveau]: facile
