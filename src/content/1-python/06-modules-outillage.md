---
id: py-outillage
track: python
order: 6
title: Modules, environnements, typage, tests et nouveautés
level: Intermédiaire
summary: Modules et packages, imports, venv et pip (PEP 668 sur Debian), pyproject.toml, annotations de type, logging, pytest et unittest, Ruff, et les nouveautés de Python 3.12 à 3.15.
---

Écrire du Python correct ne suffit pas : en équipe, on attend que tu saches **isoler un environnement**, **tester**, **journaliser** et respecter l'outillage de qualité. Sur un poste Odoo/OCA, c'est concret : chaque module est un **package Python**, les tests tournent dans la CI de l'OCA, et `pre-commit` refuse ton code s'il n'est pas formaté.

## Modules et packages

- Un **module** est un fichier `.py`. Un **package** est un dossier contenant un `__init__.py` (exécuté au premier import du package).
- `import paquet.module` charge le module **une seule fois** par processus (mis en cache dans `sys.modules`). Les imports suivants réutilisent l'objet module.
- Un module Odoo est exactement ça : un package Python avec un `__init__.py` qui importe ses sous-packages (`from . import models, wizards`), plus un fichier `__manifest__.py`.

```python
# mon_module/__init__.py
from . import models

# mon_module/models/__init__.py
from . import res_partner
from . import cooperative_activity
```

**Oublier une ligne d'import dans un `__init__.py`** est une cause fréquente de « mon modèle n'existe pas » dans Odoo : le fichier n'est jamais exécuté, donc la classe jamais définie.

### Imports absolus et relatifs

```python
from odoo import api, fields, models     # absolu
from . import utils                      # relatif : même package
from ..models import partner             # relatif : package parent
```

Un import relatif ne marche que **dans un package** : lancer directement `python b.py` qui contient `from .a import X` lève `ImportError: attempted relative import with no known parent package`. On lance plutôt `python -m paquet.b`.

### `if __name__ == "__main__":`

`__name__` vaut `"__main__"` quand le fichier est exécuté comme script, et le nom du module quand il est importé. Ce garde permet d'avoir un fichier à la fois importable et exécutable.

### Imports circulaires

Si `a` importe `b` et `b` importe `a`, l'un des deux voit l'autre **à moitié initialisé**. Solutions : déplacer le code commun dans un troisième module, importer à l'intérieur de la fonction, ou revoir le découpage.

## Environnements virtuels et dépendances

```bash
python3 -m venv .venv               # crée un environnement isolé
source .venv/bin/activate
pip install -r requirements.txt
pip freeze > requirements.txt       # fige les versions exactes
```

Pourquoi isoler : deux projets peuvent avoir besoin de versions incompatibles de la même bibliothèque, et le Python du système appartient… au système.

Sur **Debian 12 et 13** (et Ubuntu récents), `pip install` hors d'un venv est refusé avec l'erreur `externally-managed-environment` (**PEP 668**) : le gestionnaire de paquets `apt` gère le Python système, et pip ne doit pas le casser. Solutions : un **venv**, `pipx` pour les outils en ligne de commande, ou le paquet Debian `python3-xxx`. Ne force pas avec `--break-system-packages` sur un serveur.

Outils modernes :

- **`pyproject.toml`** : le fichier standard de configuration d'un projet (métadonnées, dépendances, config de Ruff, pytest, mypy…).
- **uv** (Astral) : remplace pip, venv et pip-tools, en beaucoup plus rapide (`uv venv`, `uv pip install`, `uv sync`).
- Odoo s'installe classiquement avec un venv + `pip install -r requirements.txt` du dépôt Odoo, ou via Docker.

## Annotations de type

```python
from decimal import Decimal

def total_ttc(lignes: list["Ligne"], taux: Decimal = Decimal("0.20")) -> Decimal:
    ...

def trouver(code: str) -> "Partenaire | None": ...
```

Les annotations ne sont **pas vérifiées à l'exécution** : `total_ttc("n'importe quoi")` s'exécute (et plante plus loin). Elles servent à l'IDE, à la documentation et aux vérificateurs statiques (**mypy**, **Pyright**). Syntaxe moderne : `list[int]`, `dict[str, int]`, `int | None` (3.10+), et depuis 3.12 les génériques `def premier[T](l: list[T]) -> T`.

Le code Odoo est peu annoté historiquement, mais les versions récentes en ajoutent, et c'est un bon réflexe pour tes utilitaires Python.

## Logging plutôt que print

```python
import logging

_logger = logging.getLogger(__name__)     # convention Odoo : _logger en tête de fichier

_logger.info("Import de %s lignes", len(lignes))       # formatage paresseux
_logger.warning("Partenaire %s sans SIRET", partner.id)
_logger.exception("Échec de la synchronisation")       # dans un except : ajoute la trace
```

Passe les valeurs en **arguments** plutôt qu'en f-string : le message n'est construit que si le niveau est actif, et les outils d'agrégation regroupent mieux les messages identiques. Les niveaux : `DEBUG < INFO < WARNING < ERROR < CRITICAL`. Odoo règle le niveau par logger via `--log-handler=odoo.addons.mon_module:DEBUG`.

## Tests

### pytest

```python
# test_tva.py
import pytest
from tva import total_ttc

def test_total_ttc_simple():
    assert total_ttc(100) == 120

@pytest.mark.parametrize("ht, ttc", [(0, 0), (10, 12), (99.99, 119.99)])
def test_total_ttc(ht, ttc):
    assert total_ttc(ht) == pytest.approx(ttc)

def test_montant_negatif():
    with pytest.raises(ValueError, match="négatif"):
        total_ttc(-1)

@pytest.fixture
def client():
    return Client(nom="Coop")       # fourni à chaque test qui déclare le paramètre `client`

def test_remise(client):
    assert client.remise() == 0
```

pytest découvre les fichiers `test_*.py` et les fonctions `test_*`, et réécrit les `assert` pour afficher le détail des valeurs en cas d'échec.

### unittest

La bibliothèque standard fournit `unittest` (classes `TestCase`, méthodes `assertEqual`, `assertRaises`, `setUp`). **Les tests Odoo sont basés sur `unittest`** (`TransactionCase`, `HttpCase`), on y revient dans le parcours Odoo.

## Qualité : Ruff, pre-commit

- **Ruff** : linter + formateur très rapide, qui remplace flake8, isort, pyupgrade et Black dans beaucoup de projets. Les dépôts OCA récents l'utilisent via `pre-commit`.
- **pre-commit** : lance une série de vérifications à chaque `git commit` (formatage, lint, `pylint-odoo` pour les règles propres à Odoo). Si un hook modifie un fichier, le commit est interrompu : on relit, on `git add`, on recommence.

## Nouveautés récentes du langage

| Version | À retenir |
| --- | --- |
| **3.10** (2021) | `match`/`case`, `X | Y` pour les unions de types, messages d'erreur bien meilleurs |
| **3.11** (2022) | CPython 10 à 60 % plus rapide, `ExceptionGroup` et `except*`, `tomllib`, notes d'exception |
| **3.12** (2023) | f-strings sans restriction (guillemets imbriqués, multilignes), syntaxe `def f[T]` et `type Alias = ...`, `itertools.batched`, suppression de `distutils` |
| **3.13** (2024) | nouveau REPL interactif (couleurs, édition multiligne), build **free-threaded** (sans GIL) expérimental, JIT expérimental, retrait de vieux modules (`cgi`, `telnetlib`…) |
| **3.14** (2025) | évaluation **différée des annotations** (PEP 649), **t-strings** `t"..."` (PEP 750, modèles de chaînes sûrs), `except A, B:` sans parenthèses, build free-threaded officiellement supporté, module `compression.zstd`, sous-interpréteurs (`concurrent.interpreters`) |
| **3.15** (2026) | parmi les changements annoncés : imports paresseux explicites `lazy import` (PEP 810) et mode **UTF-8 par défaut** (PEP 686) |

Côté serveurs : **Debian 12** fournit Python 3.11, **Debian 13** Python 3.13. La version de Python utilisable dépend aussi de la version d'Odoo : chaque version d'Odoo documente une version minimale de Python (3.10 pour Odoo 17 et 18) et n'est pas toujours testée sur les toutes dernières.

<!-- QUIZ -->

### Qu'est-ce qui fait d'un dossier un package Python « classique » ?
- [ ] Un fichier `setup.py`
- [x] Un fichier `__init__.py`
- [ ] Un fichier `__main__.py`
- [ ] Un fichier `requirements.txt`
> `__init__.py` est exécuté au premier import du package. (Depuis Python 3.3, les *namespace packages* peuvent s'en passer, mais Odoo et la quasi-totalité des projets en utilisent.)
[doc]: Python — Tutoriel, les paquets | https://docs.python.org/fr/3/tutorial/modules.html#packages
[niveau]: facile

### À quoi sert `if __name__ == "__main__":` ?
- [ ] À déclarer la fonction principale obligatoire
- [x] À n'exécuter un bloc que si le fichier est lancé comme script, pas quand il est importé
- [ ] À importer le module principal
- [ ] À accélérer l'exécution
> Quand le fichier est importé, `__name__` vaut le nom du module ; lancé directement, il vaut `"__main__"`.
[doc]: Python — Module __main__ | https://docs.python.org/fr/3/library/__main__.html
[niveau]: facile

### Pourquoi utiliser un environnement virtuel (`python -m venv`) ?
- [ ] Pour exécuter Python plus vite
- [x] Pour isoler les dépendances d'un projet de celles du système et des autres projets
- [ ] Pour compiler le code
- [ ] Pour pouvoir utiliser Python 2
> Chaque venv a son propre `site-packages`. Deux projets peuvent ainsi utiliser deux versions différentes d'une même bibliothèque.
[doc]: Python — Tutoriel, environnements virtuels | https://docs.python.org/fr/3/tutorial/venv.html
[niveau]: facile

### Sur Debian 12, `pip install requests` hors d'un venv échoue avec `externally-managed-environment`. Que faire ?
- [ ] Ajouter `--break-system-packages` systématiquement
- [x] Créer un venv (ou utiliser `pipx` pour un outil, ou le paquet `apt` `python3-requests`)
- [ ] Réinstaller Python
- [ ] Lancer la commande avec `sudo`
> C'est la PEP 668 : le Python système est géré par `apt`, pip ne doit pas le modifier. `sudo pip` est encore pire, il peut casser des outils système.
[doc]: PEP 668 — Marking Python base environments as externally managed (EN) | https://peps.python.org/pep-0668/

### Les annotations de type sont-elles vérifiées à l'exécution ?
```python
def double(x: int) -> int:
    return x * 2

double("ab")
```
- [ ] Oui, `TypeError`
- [x] Non, la fonction renvoie `"abab"`
- [ ] Oui, mais seulement un avertissement
- [ ] Seulement en mode debug
> L'interpréteur ignore les annotations (il les stocke seulement). Il faut un vérificateur statique (mypy, Pyright) ou une bibliothèque de validation (Pydantic) pour les exploiter.
[doc]: Python — Module typing | https://docs.python.org/fr/3/library/typing.html
[niveau]: facile

### Dans un module Odoo, tu as écrit `models/cooperative.py` mais le modèle n'apparaît pas. Cause la plus probable ?
- [ ] Le fichier doit s'appeler `cooperative_model.py`
- [x] Le fichier n'est pas importé dans `models/__init__.py`, donc la classe n'est jamais définie
- [ ] Il faut redémarrer PostgreSQL
- [ ] Les modèles doivent être déclarés dans le manifeste
> Python n'exécute un fichier que s'il est importé. Chaque niveau du module (`__init__.py` racine, puis `models/__init__.py`) doit importer ses enfants.
[doc]: Odoo — Tutoriel serveur, structure d'un module | https://www.odoo.com/documentation/18.0/fr/developer/tutorials/server_framework_101/02_newapp.html
[niveau]: facile

### Pourquoi écrire `_logger.info("Import de %s lignes", n)` plutôt que `_logger.info(f"Import de {n} lignes")` ?
- [ ] La f-string lève une erreur dans `logging`
- [x] Le message n'est formaté que si le niveau INFO est actif, et les outils regroupent mieux les messages au gabarit identique
- [ ] `%s` est plus lisible
- [ ] C'est obligatoire depuis Python 3.12
> Le formatage paresseux évite un coût inutile en DEBUG désactivé, et garde un gabarit stable. Pylint (et `pylint-odoo`) signalent d'ailleurs les f-strings dans les appels de logging.
[doc]: Python — Logging HOWTO, optimisation | https://docs.python.org/fr/3/howto/logging.html#optimization
[niveau]: intermédiaire

### Que se passe-t-il si on lance `python paquet/b.py` alors que `b.py` contient `from .a import X` ?
- [ ] Ça fonctionne
- [x] `ImportError: attempted relative import with no known parent package`
- [ ] `ModuleNotFoundError: No module named 'a'`
- [ ] Python importe `a` depuis le dossier courant
> Lancé comme script, `b.py` n'appartient à aucun package. Il faut `python -m paquet.b` depuis le dossier parent.
[doc]: Python — Tutoriel, références internes dans un paquet | https://docs.python.org/fr/3/tutorial/modules.html#intra-package-references
[niveau]: intermédiaire

### Combien de fois le code d'un module est-il exécuté si on l'importe dans dix fichiers différents ?
- [x] Une fois par processus ; les imports suivants réutilisent le module mis en cache dans `sys.modules`
- [ ] Dix fois
- [ ] Une fois par fichier qui l'importe
- [ ] Zéro, il est compilé à l'avance
> C'est pourquoi le code « de niveau module » (définitions de classes, enregistrement de décorateurs) ne s'exécute qu'une fois. `importlib.reload` force une réexécution.
[doc]: Python — Le système d'importation | https://docs.python.org/fr/3/reference/import.html#the-module-cache
[niveau]: intermédiaire

### Avec pytest, comment tester qu'une fonction lève une `ValueError` ?
- [ ] `assert raises ValueError: f()`
- [x] `with pytest.raises(ValueError): f()`
- [ ] `pytest.assert_raises(f, ValueError)`
- [ ] `try: f() except ValueError: pass`
> Le `try/except` seul ne fait pas échouer le test si aucune exception n'est levée. `pytest.raises(..., match="regex")` vérifie aussi le message.
[doc]: pytest — Assertions about expected exceptions (EN) | https://docs.pytest.org/en/stable/how-to/assert.html#assertions-about-expected-exceptions
[niveau]: facile

### À quoi sert une fixture pytest ?
- [ ] À figer la version des dépendances
- [x] À fournir une ressource préparée (objet, base, fichier temporaire) aux tests qui la déclarent en paramètre
- [ ] À ignorer un test
- [ ] À paralléliser les tests
> pytest injecte la fixture par son nom. Avec `yield` dans la fixture, le code après `yield` sert de nettoyage.
[doc]: pytest — How to use fixtures (EN) | https://docs.pytest.org/en/stable/how-to/fixtures.html
[niveau]: intermédiaire

### Sur quel framework de test reposent les tests d'Odoo ?
- [ ] pytest
- [x] `unittest` (avec des classes Odoo comme `TransactionCase` et `HttpCase`)
- [ ] nose
- [ ] doctest
> On écrit des classes héritant de `odoo.tests.TransactionCase`, avec les assertions de `unittest` (`assertEqual`, `assertRaises`…). Ils se lancent via `odoo-bin --test-enable` ou `--test-tags`.
[doc]: Odoo — Tests | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/testing.html
[niveau]: intermédiaire

### Que fait `pre-commit` dans un dépôt OCA ?
- [ ] Il déploie le code en production
- [x] Il lance des vérifications (formatage, lint, règles Odoo) avant chaque commit et peut corriger les fichiers automatiquement
- [ ] Il fusionne la branche principale
- [ ] Il génère la documentation
> Les mêmes hooks tournent dans la CI : un commit qui ne passe pas `pre-commit` en local échouera sur la pull request. On l'installe avec `pre-commit install`.
[doc]: pre-commit (EN) | https://pre-commit.com/
[niveau]: facile

### Quelle nouveauté de Python 3.12 concerne directement les f-strings ?
- [ ] Les f-strings deviennent paresseuses
- [x] Leur grammaire est formalisée : on peut réutiliser le même type de guillemets à l'intérieur, écrire sur plusieurs lignes et y mettre des commentaires
- [ ] Elles sont remplacées par les t-strings
- [ ] Elles acceptent `%s`
> PEP 701. Exemple désormais valide : `f"{", ".join(noms)}"`.
[doc]: Python — Nouveautés de Python 3.12 | https://docs.python.org/fr/3/whatsnew/3.12.html
[niveau]: avancé

### Que sont les t-strings introduites par Python 3.14 (`t"Bonjour {nom}"`) ?
- [ ] Des f-strings traduites automatiquement
- [x] Des modèles de chaînes qui renvoient un objet `Template` (parties statiques et valeurs séparées) au lieu d'une chaîne, pour un traitement sûr (échappement HTML, SQL…)
- [ ] Des chaînes typées
- [ ] Des chaînes de temps
> PEP 750. Contrairement à une f-string, rien n'est concaténé : une fonction de traitement décide comment insérer chaque valeur, ce qui évite les injections.
[doc]: Python — Nouveautés de Python 3.14 | https://docs.python.org/fr/3/whatsnew/3.14.html
[niveau]: avancé

### Qu'apporte le build « free-threaded » de Python (3.13 expérimental, 3.14 supporté) ?
- [ ] Des threads gratuits sur le cloud
- [x] Une version de CPython sans GIL, où plusieurs threads peuvent exécuter du code Python en parallèle sur plusieurs cœurs
- [ ] L'asynchronisme sans `async`
- [ ] La suppression des threads
> C'est un exécutable distinct (`python3.14t`). Le build classique avec GIL reste celui par défaut ; certaines extensions C doivent être adaptées.
[doc]: Python — Support du free-threading | https://docs.python.org/fr/3/howto/free-threading-python.html
[niveau]: avancé

### Quelle version de Python fournit Debian 13 (trixie) ?
- [ ] 3.9
- [ ] 3.11
- [x] 3.13
- [ ] 3.14
> Debian 12 (bookworm) fournit 3.11, Debian 13 (trixie, août 2025) 3.13. C'est à croiser avec la version minimale exigée par ta version d'Odoo.
[doc]: Debian — Paquet python3 (trixie) | https://packages.debian.org/trixie/python3
[niveau]: intermédiaire
