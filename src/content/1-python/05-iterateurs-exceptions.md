---
id: py-iterateurs
track: python
order: 5
title: Itérateurs, générateurs, exceptions et context managers
level: Intermédiaire
summary: Protocole d'itération, générateurs et yield, itertools, exceptions (hiérarchie, try/except/else/finally, chaînage, exceptions personnalisées) et instruction with.
---

Ce chapitre couvre les mécanismes qui rendent le code Python **sobre en mémoire** et **robuste aux erreurs**. Dans un ERP, on traite souvent des milliers de lignes (écritures comptables, imports CSV, synchronisations) : savoir itérer paresseusement et gérer proprement les erreurs fait la différence entre un script qui tient et un script qui plante à la ligne 8 000 en laissant des données à moitié écrites.

## Le protocole d'itération

Un **itérable** est un objet qu'on peut parcourir (`list`, `dict`, `str`, fichier, recordset Odoo…) : il a une méthode `__iter__` qui renvoie un **itérateur**. Un itérateur a une méthode `__next__` qui renvoie l'élément suivant ou lève `StopIteration` à la fin.

```python
it = iter([1, 2])
next(it)   # 1
next(it)   # 2
next(it)   # StopIteration
```

Une boucle `for` fait exactement ça : `iter()`, puis `next()` jusqu'à `StopIteration`. Un itérateur est **à usage unique** : une fois épuisé, il reste vide.

Autres pièges :

- Modifier un dict (ajouter/supprimer une clé) pendant qu'on le parcourt lève `RuntimeError`. Itère sur `list(d)` si tu dois le modifier.
- Modifier une liste pendant qu'on la parcourt ne lève rien, mais saute des éléments.

## Générateurs

Une fonction qui contient `yield` devient une **fonction génératrice** : l'appeler n'exécute rien, elle renvoie un générateur. Le corps s'exécute **à la demande**, jusqu'au prochain `yield`, puis se met en pause.

```python
def lire_lignes(chemin):
    with open(chemin, encoding="utf-8") as f:
        for ligne in f:
            if ligne.strip():
                yield ligne.rstrip("\n")

for ligne in lire_lignes("export.csv"):   # une ligne en mémoire à la fois
    traiter(ligne)
```

Expression génératrice : comme une compréhension, mais avec des parenthèses, et **paresseuse**.

```python
total = sum(l.montant for l in lignes)    # pas de liste intermédiaire
```

`yield from autre_generateur()` délègue à un sous-générateur.

### Traitement par lots

```python
from itertools import batched          # Python 3.12+

for lot in batched(ids, 500):
    traiter(lot)
```

Le même besoin existe dans Odoo (`split_every` dans `odoo.tools`) pour éviter de charger 100 000 enregistrements d'un coup, ou pour commiter par lots dans un script de migration.

### `itertools` en bref

| Fonction | Rôle |
| --- | --- |
| `chain(a, b)` | enchaîne des itérables |
| `islice(it, n)` | prend les n premiers éléments d'un itérateur |
| `groupby(it, key)` | regroupe des éléments **consécutifs** de même clé (trier avant !) |
| `count()`, `cycle()`, `repeat()` | itérateurs infinis |
| `product`, `permutations`, `combinations` | combinatoire |
| `pairwise(it)` | paires consécutives (3.10+) |

Aussi utiles : `enumerate`, `zip` (s'arrête au plus court ; `strict=True` pour lever une erreur si les longueurs diffèrent), `reversed`, `any`, `all`, `sorted`, `min`/`max` avec `key=`.

## Exceptions

```python
try:
    montant = Decimal(texte)
except InvalidOperation:
    montant = Decimal(0)
except (TypeError, ValueError) as e:
    logger.warning("valeur invalide : %s", e)
    raise
else:
    print("conversion réussie")      # seulement si AUCUNE exception
finally:
    nettoyer()                       # TOUJOURS, même après return ou exception
```

- Attrape les exceptions **les plus précises possible**. `except Exception:` est un filet de sécurité de dernier recours, et `except:` nu attrape aussi `KeyboardInterrupt` et `SystemExit` : à proscrire.
- `raise` seul relance l'exception courante avec sa trace d'origine.
- `finally` s'exécute même si le bloc `try` fait un `return`.

### Hiérarchie

`BaseException` → `Exception` → (`ValueError`, `TypeError`, `KeyError`, `LookupError`, `OSError`…). `KeyboardInterrupt`, `SystemExit` et `GeneratorExit` héritent directement de `BaseException`, **pas** de `Exception`, pour ne pas être avalées par un `except Exception`.

### Exceptions personnalisées et chaînage

```python
class ErreurImport(Exception):
    """Erreur métier lors de l'import d'un relevé."""

try:
    ligne = parser(brut)
except KeyError as e:
    raise ErreurImport(f"colonne manquante : {e}") from e   # conserve la cause
```

`raise ... from e` remplit `__cause__` : la trace affiche les deux erreurs (« The above exception was the direct cause… »). `from None` masque la cause.

Dans Odoo, on lève des exceptions **métier** affichées proprement à l'utilisateur : `UserError` (action impossible), `ValidationError` (contrainte non respectée), `AccessError`, `MissingError`. Toutes viennent de `odoo.exceptions`. Une exception non attrapée dans une requête provoque un **rollback** de la transaction.

### Groupes d'exceptions (3.11+)

`ExceptionGroup` et `except*` gèrent plusieurs erreurs levées en même temps (tâches concurrentes, validations multiples). Chaque `except*` traite la partie du groupe qui le concerne.

## Context managers et `with`

`with` garantit qu'une ressource est **libérée**, même en cas d'exception :

```python
with open("rapport.csv", "w", encoding="utf-8", newline="") as f:
    writer = csv.writer(f)
    writer.writerows(lignes)
# le fichier est fermé ici, quoi qu'il arrive
```

Un objet est un context manager s'il implémente `__enter__` (sa valeur de retour est liée par `as`) et `__exit__` (appelé à la sortie ; s'il renvoie `True`, l'exception est supprimée).

Le plus simple pour en écrire un : `contextlib.contextmanager` sur un générateur.

```python
from contextlib import contextmanager

@contextmanager
def chrono(nom):
    debut = time.perf_counter()
    try:
        yield
    finally:
        print(f"{nom} : {time.perf_counter() - debut:.2f} s")

with chrono("import"):
    importer()
```

`contextlib` fournit aussi `suppress(FileNotFoundError)`, `ExitStack`, `closing`, `chdir`.

Dans Odoo, tu croiseras `with self.env.cr.savepoint():` (annule seulement le bloc en cas d'erreur, sans perdre toute la transaction) et, dans les tests, `with self.assertRaises(UserError):`.

<!-- QUIZ -->

### Que se passe-t-il quand on appelle une fonction qui contient `yield` ?
- [ ] Son corps s'exécute jusqu'au premier `yield`
- [x] Rien ne s'exécute : elle renvoie un objet générateur, le corps démarre au premier `next()`
- [ ] Elle renvoie une liste de toutes les valeurs
- [ ] Elle lève `StopIteration`
> Le générateur est paresseux : chaque `next()` exécute le code jusqu'au `yield` suivant, puis met la fonction en pause en conservant son état local.
[doc]: Python — Tutoriel, générateurs | https://docs.python.org/fr/3/tutorial/classes.html#generators
[niveau]: facile

### Quelle différence entre `[x * 2 for x in data]` et `(x * 2 for x in data)` ?
- [ ] Aucune
- [x] La première construit toute la liste en mémoire, la seconde est une expression génératrice qui produit les valeurs à la demande
- [ ] La seconde crée un tuple
- [ ] La seconde est une erreur de syntaxe
> Pour une agrégation (`sum`, `max`, `any`) sur un gros volume, l'expression génératrice évite d'allouer une liste intermédiaire.
[doc]: Python — Tutoriel, expressions et générateurs | https://docs.python.org/fr/3/tutorial/classes.html#generator-expressions
[niveau]: facile

### Quand s'exécute le bloc `finally` ?
- [ ] Seulement si une exception a été levée
- [ ] Seulement si aucune exception n'a été levée
- [x] Toujours, y compris si le `try` contient un `return` ou si une exception remonte
- [ ] Seulement si un `except` correspond
> `finally` sert au nettoyage garanti. Pour le code « si tout s'est bien passé », c'est le bloc `else`.
[doc]: Python — Tutoriel, actions de nettoyage | https://docs.python.org/fr/3/tutorial/errors.html#defining-clean-up-actions
[niveau]: facile

### Quel est l'intérêt principal de `with open(...) as f:` ?
- [ ] Ouvrir le fichier plus vite
- [x] Garantir la fermeture du fichier à la sortie du bloc, même en cas d'exception
- [ ] Lire le fichier entièrement en mémoire
- [ ] Ouvrir le fichier en lecture seule
> Le fichier est un context manager : son `__exit__` appelle `close()`. Sans `with`, une exception entre `open` et `close` laisserait le fichier ouvert.
[doc]: Python — Tutoriel, lecture et écriture de fichiers | https://docs.python.org/fr/3/tutorial/inputoutput.html#reading-and-writing-files
[niveau]: facile

### Qu'affiche ce code ?
```python
gen = (x * x for x in range(3))
print(sum(gen), sum(gen))
```
- [ ] `5 5`
- [x] `5 0`
- [ ] `0 5`
- [ ] Une erreur
> Un générateur est un itérateur à usage unique : le premier `sum` l'épuise, le second ne reçoit aucun élément.
[doc]: Python — Glossaire : itérateur | https://docs.python.org/fr/3/glossary.html#term-iterator
[niveau]: intermédiaire

### Pourquoi `except:` (sans type) est-il déconseillé ?
- [ ] C'est une erreur de syntaxe en Python 3
- [x] Il attrape tout, y compris `KeyboardInterrupt` et `SystemExit`, et masque les bugs
- [ ] Il est plus lent
- [ ] Il n'attrape que `Exception`
> Un `except:` nu équivaut à `except BaseException:`. Même `except Exception:` doit rester exceptionnel et, de préférence, journaliser et relancer.
[doc]: PEP 8 — Programming Recommendations (EN) | https://peps.python.org/pep-0008/#programming-recommendations
[niveau]: facile

### `KeyboardInterrupt` est-elle attrapée par `except Exception:` ?
- [ ] Oui
- [x] Non, elle hérite de `BaseException` directement
- [ ] Seulement sous Windows
- [ ] Seulement dans un thread
> `KeyboardInterrupt`, `SystemExit` et `GeneratorExit` sont hors de `Exception` justement pour ne pas être interceptées par les gestionnaires génériques.
[doc]: Python — Hiérarchie des exceptions | https://docs.python.org/fr/3/library/exceptions.html#exception-hierarchy
[niveau]: intermédiaire

### Quand s'exécute le bloc `else` d'un `try` ?
- [ ] Quand une exception est levée et non attrapée
- [x] Quand le bloc `try` s'est terminé sans lever d'exception
- [ ] Toujours, après `finally`
- [ ] Quand aucun `except` n'est défini
> Mettre dans `else` le code qui ne doit pas être protégé par le `try` évite d'attraper par erreur une exception qu'il lèverait.
[doc]: Python — Tutoriel, gestion des exceptions | https://docs.python.org/fr/3/tutorial/errors.html#handling-exceptions

### Que fait `raise ErreurImport("...") from e` ?
- [ ] Il remplace silencieusement `e`
- [x] Il lève la nouvelle exception en enregistrant `e` comme cause (`__cause__`), visible dans la trace
- [ ] Il relance `e`
- [ ] Il attrape `e`
> Le chaînage explicite garde l'origine technique (une `KeyError`) tout en exposant une erreur métier compréhensible.
[doc]: Python — Tutoriel, chaînage d'exceptions | https://docs.python.org/fr/3/tutorial/errors.html#exception-chaining

### Que lève ce code ?
```python
d = {"a": 1}
for k in d:
    d["b"] = 2
```
- [ ] Rien, `d` vaut `{"a": 1, "b": 2}`
- [x] `RuntimeError: dictionary changed size during iteration`
- [ ] `KeyError`
- [ ] Une boucle infinie
> On ne change pas la taille d'un dict pendant son parcours. Solution : itérer sur une copie des clés (`for k in list(d):`).
[doc]: Python — Types natifs, vues de dictionnaire | https://docs.python.org/fr/3/library/stdtypes.html#dictionary-view-objects
[niveau]: intermédiaire

### Que fait `yield from sous_generateur()` ?
- [ ] Il renvoie le sous-générateur comme une seule valeur
- [x] Il délègue : chaque valeur produite par le sous-générateur est produite par le générateur courant
- [ ] Il exécute le sous-générateur dans un thread
- [ ] Il convertit en liste
> Équivaut (en simplifiant) à `for x in sous_generateur(): yield x`, en transmettant aussi `send()` et les exceptions.
[doc]: Python — Expressions yield | https://docs.python.org/fr/3/reference/expressions.html#yield-expressions
[niveau]: intermédiaire

### Pourquoi faut-il trier les données avant `itertools.groupby` ?
- [ ] Parce que `groupby` trie de façon instable
- [x] Parce que `groupby` ne regroupe que les éléments **consécutifs** ayant la même clé
- [ ] Parce que sinon il lève une erreur
- [ ] Ce n'est pas nécessaire
> Sans tri préalable sur la même clé, on obtient plusieurs groupes pour une même valeur. Alternative sans tri : un `defaultdict(list)`.
[doc]: Python — itertools.groupby | https://docs.python.org/fr/3/library/itertools.html#itertools.groupby
[niveau]: intermédiaire

### Quelles méthodes un objet doit-il définir pour être utilisable avec `with` ? (plusieurs réponses)
- [x] `__enter__`
- [x] `__exit__`
- [ ] `__iter__`
- [ ] `__close__`
> `__enter__` est appelé à l'entrée (son résultat est lié par `as`), `__exit__(type, valeur, trace)` à la sortie. Si `__exit__` renvoie une valeur vraie, l'exception est supprimée.
[doc]: Python — Modèle de données, gestionnaires de contexte | https://docs.python.org/fr/3/reference/datamodel.html#with-statement-context-managers

### Avec `@contextmanager`, où se place le code de nettoyage pour qu'il s'exécute même en cas d'exception dans le bloc `with` ?
```python
@contextmanager
def ressource():
    r = ouvrir()
    yield r
    fermer(r)
```
- [ ] Le code est correct tel quel
- [x] Il faut entourer le `yield` d'un `try/finally` et mettre `fermer(r)` dans le `finally`
- [ ] Il faut mettre `fermer(r)` avant le `yield`
- [ ] Il faut remplacer `yield` par `return`
> Une exception dans le bloc `with` est relancée **au point du `yield`** : sans `try/finally`, la ligne `fermer(r)` n'est jamais atteinte.
[doc]: Python — contextlib.contextmanager | https://docs.python.org/fr/3/library/contextlib.html#contextlib.contextmanager
[niveau]: avancé

### Dans Odoo, quelle exception lever pour refuser une action utilisateur avec un message lisible (« Impossible d'annuler une facture payée ») ?
- [ ] `Exception`
- [ ] `ValueError`
- [x] `odoo.exceptions.UserError`
- [ ] `AssertionError`
> `UserError` est affichée dans une boîte de dialogue, sans trace technique. Pour une contrainte de cohérence (dans un `@api.constrains`), on utilise `ValidationError`. Dans les deux cas, la transaction est annulée.
[doc]: Odoo — ORM, exceptions | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/orm.html#exceptions
[niveau]: facile

### À quoi sert `with self.env.cr.savepoint():` dans Odoo ?
- [ ] À commiter la transaction en cours
- [x] À créer un point de sauvegarde : si le bloc lève une exception, seules ses opérations sont annulées, pas toute la transaction
- [ ] À verrouiller la table
- [ ] À ouvrir une nouvelle connexion à la base
> Utile dans une boucle d'import : une ligne en erreur est annulée et journalisée, les autres continuent. Sans savepoint, une erreur SQL laisse la transaction PostgreSQL inutilisable.
[doc]: PostgreSQL — SAVEPOINT | https://docs.postgresql.fr/current/sql-savepoint.html
[niveau]: avancé

### Que fait `zip([1, 2, 3], ["a", "b"])` ?
- [ ] Lève une erreur car les longueurs diffèrent
- [x] Produit `(1, "a"), (2, "b")` et s'arrête au plus court
- [ ] Complète avec `None`
- [ ] Produit `(1, 2, 3), ("a", "b")`
> Pour lever une erreur en cas de longueurs différentes : `zip(..., strict=True)` (3.10+). Pour compléter : `itertools.zip_longest`.
[doc]: Python — Fonctions natives, zip | https://docs.python.org/fr/3/library/functions.html#zip
[niveau]: facile
