---
id: odoo-securite
track: odoo
order: 5
title: Sécurité, données, tests et comptabilité
level: Avancé
summary: Groupes, droits d'accès (ir.model.access.csv), règles d'enregistrement, multi-société, fichiers de données XML (xml id, noupdate), crons, scripts de migration, tests (TransactionCase, Form, tags) et les bases comptables et analytiques d'Odoo.
---

Ce chapitre réunit ce qui sépare un module « qui marche sur mon poste » d'un module qu'on peut **mettre en production** dans une coopérative de 500 personnes : qui a le droit de voir quoi, comment livrer des données de configuration, comment faire évoluer les données existantes, comment **tester**. Il termine par l'essentiel de la **comptabilité** dans Odoo, car l'offre mentionne explicitement « la comptabilité de chaque activité ».

## Sécurité : trois niveaux

### 1. Les groupes

```xml
<!-- security/security.xml -->
<record id="module_category_cooperative" model="ir.module.category">
    <field name="name">Coopérative</field>
</record>
<record id="group_user" model="res.groups">
    <field name="name">Utilisateur</field>
    <field name="category_id" ref="module_category_cooperative"/>
</record>
<record id="group_manager" model="res.groups">
    <field name="name">Responsable</field>
    <field name="category_id" ref="module_category_cooperative"/>
    <field name="implied_ids" eval="[Command.link(ref('group_user'))]"/>
</record>
```

`implied_ids` : être responsable **implique** d'être utilisateur. (Odoo 19 a réorganisé la présentation des groupes avec des « privilèges » ; le principe reste le même.)

### 2. Les droits d'accès (ACL) par modèle

```csv
id,name,model_id:id,group_id:id,perm_read,perm_write,perm_create,perm_unlink
access_activity_user,activity user,model_cooperative_activity,group_user,1,1,1,0
access_activity_manager,activity manager,model_cooperative_activity,group_manager,1,1,1,1
access_activity_line_user,activity line user,model_cooperative_activity_line,group_user,1,1,1,1
```

- `model_id:id` : `model_` + nom du modèle avec des `_` à la place des points.
- Un groupe vide (`group_id` non renseigné) donne le droit à **tout le monde**, y compris le portail : à éviter.
- Les droits **s'additionnent** : un utilisateur a un droit si **un** de ses groupes l'a.
- Un modèle sans aucune ligne d'accès n'est accessible qu'au superutilisateur, et Odoo affiche un avertissement au chargement. **Chaque nouveau modèle a besoin de ses ACL**, y compris les `TransientModel` (assistants).

### 3. Les règles d'enregistrement (record rules)

Les ACL disent « peut lire les activités » ; les règles disent **lesquelles** :

```xml
<record id="activity_rule_own" model="ir.rule">
    <field name="name">Activités : seulement les siennes</field>
    <field name="model_id" ref="model_cooperative_activity"/>
    <field name="domain_force">[("user_id", "=", user.id)]</field>
    <field name="groups" eval="[Command.link(ref('group_user'))]"/>
</record>
<record id="activity_rule_all" model="ir.rule">
    <field name="name">Activités : toutes (responsables)</field>
    <field name="model_id" ref="model_cooperative_activity"/>
    <field name="domain_force">[(1, "=", 1)]</field>
    <field name="groups" eval="[Command.link(ref('group_manager'))]"/>
</record>
<record id="activity_rule_company" model="ir.rule">
    <field name="name">Activités : multi-société</field>
    <field name="model_id" ref="model_cooperative_activity"/>
    <field name="domain_force">[("company_id", "in", company_ids)]</field>
    <!-- pas de groupe : règle GLOBALE -->
</record>
```

Combinaison :

- Les règles **globales** (sans groupe) se combinent en **ET** : elles restreignent tout le monde.
- Les règles **de groupe** se combinent en **OU** entre elles : un responsable voit l'union de « les siennes » et « toutes », donc toutes.
- Résultat final : (globales en ET) ET (règles de groupe en OU).

Variables disponibles dans `domain_force` : `user`, `company_id`, `company_ids`, `time`.

### Sécurité côté code

- `sudo()` contourne ACL **et** règles : chaque usage doit être justifié et limité.
- Le SQL brut contourne aussi tout : paramètre toujours tes requêtes, et filtre toi-même par société si nécessaire.
- Les champs avec `groups="..."` sont invisibles et inaccessibles pour les autres utilisateurs.
- Les méthodes publiques sont appelables par RPC : vérifie les droits **dans** la méthode si elle fait quelque chose de sensible.

## Fichiers de données

```xml
<odoo>
    <record id="seq_cooperative_activity" model="ir.sequence">
        <field name="name">Activité</field>
        <field name="code">cooperative.activity</field>
        <field name="prefix">ACT/%(year)s/</field>
        <field name="padding">5</field>
    </record>

    <data noupdate="1">
        <record id="ir_cron_activity_reminder" model="ir.cron">
            <field name="name">Coopérative : relances des activités</field>
            <field name="model_id" ref="model_cooperative_activity"/>
            <field name="state">code</field>
            <field name="code">model._cron_send_reminders()</field>
            <field name="interval_number">1</field>
            <field name="interval_type">days</field>
        </record>
    </data>
</odoo>
```

- Chaque `<record id="...">` crée un **XML id** (`module.id`), stocké dans `ir.model.data`. On s'y réfère avec `ref="..."` dans le XML, `self.env.ref("module.id")` en Python.
- `eval="..."` évalue une expression Python (`eval="True"`, `eval="[Command.set([ref('x')])]"`) ; `ref="..."` pointe un enregistrement.
- **`noupdate="1"`** : les enregistrements sont créés à l'installation mais **jamais écrasés** par une mise à jour. À utiliser pour ce que l'utilisateur peut modifier (crons, modèles d'e-mail, règles de sécurité qu'on veut ajustables). Contrepartie : corriger un tel enregistrement demande un script de migration.
- Données CSV : pratiques pour les ACL et des listes de référence.
- `demo/` : données de démonstration, jamais en production.

### Scripts de migration

Quand une nouvelle version d'un module doit **transformer des données existantes** (renommer un champ, convertir des valeurs, remplir une nouvelle colonne), on incrémente la `version` du manifeste et on ajoute :

```text
cooperative_activity/migrations/17.0.1.1.0/pre-migrate.py    # avant la mise à jour du schéma
cooperative_activity/migrations/17.0.1.1.0/post-migrate.py   # après
```

```python
def migrate(cr, version):
    cr.execute("UPDATE cooperative_activity SET state = 'running' WHERE state = 'open'")
```

Le paquet OCA **openupgradelib** fournit des fonctions utilitaires (renommer des champs, des modèles, des XML ids) utilisées partout dans ces scripts.

## Tests

```python
# tests/test_activity.py
from odoo import Command
from odoo.exceptions import ValidationError
from odoo.tests import Form, TransactionCase, tagged

@tagged("post_install", "-at_install")
class TestActivity(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.partner = cls.env["res.partner"].create({"name": "Atelier Bois", "email": "bois@exemple.coop"})
        cls.activity = cls.env["cooperative.activity"].create({
            "name": "Menuiserie",
            "entrepreneur_id": cls.partner.id,
        })

    def test_total(self):
        self.activity.line_ids = [Command.create({"label": "Bois", "amount": 300})]
        self.assertEqual(self.activity.amount_total, 300)

    def test_dates(self):
        with self.assertRaises(ValidationError):
            self.activity.write({"date_start": "2026-05-01", "date_end": "2026-04-01"})

    def test_form_onchange(self):
        with Form(self.env["cooperative.activity"]) as form:     # simule le formulaire (onchange compris)
            form.name = "Traiteur"
            form.entrepreneur_id = self.partner
        self.assertEqual(form.record.email, self.partner.email)
```

- `TransactionCase` : chaque test tourne dans une transaction **annulée à la fin** ; les données de `setUpClass` sont partagées par les tests de la classe.
- `HttpCase` : tests avec un serveur HTTP, et **tours** (scénarios JavaScript dans le navigateur).
- `Form` : simule un formulaire, **déclenche les onchange** et vérifie les champs requis.
- `@tagged("post_install", "-at_install")` : exécuter après l'installation de tous les modules plutôt que juste après celle du module.
- Le fichier doit être importé dans `tests/__init__.py`.
- Lancer : `odoo-bin -d test_db -i cooperative_activity --test-tags /cooperative_activity --stop-after-init`.

Dans la CI de l'OCA, chaque pull request installe le module et ses dépendances sur une base vierge et lance ses tests ; la **couverture** est mesurée.

## Comptabilité : l'essentiel pour un développeur

Une coopérative d'activité et d'emploi (CAE) tient une comptabilité **par activité** : chaque entrepreneur·e doit pouvoir suivre son chiffre d'affaires, ses charges, son résultat. Dans Odoo, les objets clés :

| Modèle | Rôle |
| --- | --- |
| `account.move` | une **pièce** : facture client (`move_type="out_invoice"`), facture fournisseur (`in_invoice`), avoir (`out_refund`), écriture diverse (`entry`) |
| `account.move.line` | les **lignes d'écriture** : compte, débit, crédit, partenaire, analytique |
| `account.journal` | journaux (ventes, achats, banque, opérations diverses) |
| `account.account` | plan comptable |
| `account.tax` | taxes (TVA) |
| `account.analytic.account` | comptes **analytiques** : axe de suivi transversal (par activité, par projet) |
| `account.payment`, rapprochement | paiements et lettrage |

Points d'attention :

- Une pièce comptabilisée (`state="posted"`, via `action_post`) **n'est plus modifiable** librement : on corrige par un avoir ou une contre-passation. C'est une exigence légale (inaltérabilité).
- Toute pièce est **équilibrée** : somme des débits = somme des crédits.
- La **comptabilité analytique** répond au besoin « comptabilité de chaque activité » : depuis Odoo 16, chaque ligne porte une `analytic_distribution` (un JSON `{id_compte_analytique: pourcentage}`), ce qui permet de répartir une charge sur plusieurs activités.
- Les montants : utilise les champs `Monetary` et les outils d'arrondi de la devise (`currency.round`, `float_compare`), jamais de comparaison directe de flottants.
- Odoo Community fournit la facturation et la comptabilité de base ; beaucoup de rapports (grand livre, balance, FEC…) viennent des dépôts OCA `account-financial-reporting`, `account-financial-tools`, `mis-builder` et `l10n-france`.

<!-- QUIZ -->

### Que se passe-t-il si un nouveau modèle n'a aucune ligne dans `ir.model.access.csv` ?
- [ ] Tout le monde peut y accéder
- [x] Seul le superutilisateur peut y accéder, et Odoo affiche un avertissement au chargement du module
- [ ] Le module ne s'installe pas
- [ ] Les utilisateurs internes y ont accès en lecture
> Chaque modèle (y compris les assistants `TransientModel`) a besoin de lignes d'accès pour les groupes concernés.
[doc]: Odoo — Tutoriel, sécurité | https://www.odoo.com/documentation/18.0/fr/developer/tutorials/server_framework_101/04_securityintro.html
[niveau]: facile

### Dans `ir.model.access.csv`, que vaut `model_id:id` pour le modèle `cooperative.activity.line` ?
- [ ] `cooperative.activity.line`
- [x] `model_cooperative_activity_line`
- [ ] `cooperative_activity_line_model`
- [ ] `ir.model.cooperative_activity_line`
> Odoo crée automatiquement un XML id `model_<nom avec des _>` pour chaque modèle.
[doc]: Odoo — Sécurité, droits d'accès | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/security.html#access-rights
[niveau]: facile

### Quelle est la différence entre un droit d'accès (ACL) et une règle d'enregistrement ?
- [ ] Aucune
- [x] L'ACL autorise une opération sur un modèle entier (lire, écrire, créer, supprimer) ; la règle restreint les enregistrements concernés par un domaine
- [ ] L'ACL s'applique aux champs, la règle aux modèles
- [ ] La règle remplace l'ACL
> Il faut d'abord avoir l'ACL ; la règle filtre ensuite quels enregistrements sont visibles ou modifiables.
[doc]: Odoo — Sécurité, règles d'enregistrement | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/security.html#record-rules
[niveau]: facile

### Un utilisateur a deux groupes. Une règle du groupe A dit « seulement les siennes », une règle du groupe B dit « toutes ». Que voit-il ?
- [ ] Seulement les siennes (intersection)
- [x] Toutes : les règles de groupe se combinent en OU
- [ ] Rien, les règles se contredisent
- [ ] Cela dépend de l'ordre de création des règles
> Les règles de groupe s'additionnent (union). Les règles **globales**, elles, se combinent en ET et restreignent tout le monde.
[doc]: Odoo — Sécurité, règles globales et règles de groupe | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/security.html#global-rules-versus-group-rules
[niveau]: intermédiaire

### Comment se combinent deux règles d'enregistrement globales (sans groupe) sur le même modèle ?
- [x] En ET : un enregistrement doit satisfaire les deux
- [ ] En OU
- [ ] Seule la plus récente s'applique
- [ ] Elles sont ignorées
> Les règles globales sont des restrictions absolues (typiquement le multi-société). Ajouter une règle globale dans ton module peut donc restreindre l'accès pour tous les utilisateurs.
[doc]: Odoo — Sécurité, règles globales et règles de groupe | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/security.html#global-rules-versus-group-rules
[niveau]: intermédiaire

### Quelle règle globale assure qu'un utilisateur ne voit que les activités de ses sociétés autorisées ?
- [ ] `[("company_id", "=", user.company_id.id)]`
- [x] `[("company_id", "in", company_ids)]`
- [ ] `[("user_id", "=", user.id)]`
- [ ] `[(1, "=", 1)]`
> `company_ids` contient les sociétés actives dans le sélecteur de l'utilisateur. Utiliser seulement la société principale empêcherait de travailler en multi-société.
[doc]: Odoo — Multi-société, règles de sécurité | https://www.odoo.com/documentation/18.0/fr/developer/howtos/company.html#security-rules
[niveau]: avancé

### Que signifie `noupdate="1"` sur un bloc de données XML ?
- [ ] Les enregistrements ne sont jamais créés
- [x] Les enregistrements sont créés à l'installation mais ne sont pas écrasés lors des mises à jour du module
- [ ] Les enregistrements sont en lecture seule pour les utilisateurs
- [ ] Le fichier n'est chargé qu'en mode démo
> Idéal pour ce que l'utilisateur peut personnaliser (crons, modèles d'e-mail). Pour corriger un tel enregistrement, il faut un script de migration.
[doc]: Odoo — Fichiers de données | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/data.html
[niveau]: intermédiaire

### Comment récupérer en Python l'enregistrement défini en XML par `<record id="group_manager" …>` dans le module `cooperative` ?
- [ ] `self.env["res.groups"].search([("id", "=", "group_manager")])`
- [x] `self.env.ref("cooperative.group_manager")`
- [ ] `self.env.get("group_manager")`
- [ ] `ref("group_manager")`
> Le XML id complet est `module.id`. `env.ref` lève une erreur s'il n'existe pas (ou renvoie `None` avec `raise_if_not_found=False`).
[doc]: Odoo — Fichiers de données, ref | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/data.html
[niveau]: facile

### Où placer du code qui transforme les données existantes lors du passage d'un module de la version 17.0.1.0.0 à 17.0.1.1.0 ?
- [ ] Dans `__init__.py`
- [x] Dans `migrations/17.0.1.1.0/pre-migrate.py` ou `post-migrate.py`, avec une fonction `migrate(cr, version)`, et en incrémentant la version du manifeste
- [ ] Dans un fichier de données XML
- [ ] Dans la méthode `create` du modèle
> Le script `pre` s'exécute avant la mise à jour du schéma (par exemple pour sauvegarder une colonne qu'on va renommer), le script `post` après.
[doc]: Odoo — Scripts de mise à jour | https://www.odoo.com/documentation/18.0/fr/developer/reference/upgrades/upgrade_scripts.html
[niveau]: avancé

### Que garantit `TransactionCase` ?
- [ ] Que les tests s'exécutent en parallèle
- [x] Que chaque test s'exécute dans une transaction annulée à la fin : la base reste propre entre les tests
- [ ] Que les données sont commitées après chaque test
- [ ] Que les tests ont accès à un navigateur
> Les données créées dans `setUpClass` sont partagées par les tests de la classe, et chaque test repart de cet état grâce à des savepoints.
[doc]: Odoo — Tests, TransactionCase | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/testing.html#odoo.tests.TransactionCase
[niveau]: facile

### Pourquoi utiliser `odoo.tests.Form` dans un test ?
- [ ] Pour tester le rendu HTML
- [x] Pour simuler la saisie dans un formulaire : les onchange et les champs requis sont pris en compte comme dans l'interface
- [ ] Pour tester les rapports PDF
- [ ] Pour créer des enregistrements plus vite
> Un `create` direct ne déclenche pas les onchange. `Form` reproduit le comportement du client web côté serveur.
[doc]: Odoo — Tests, Form | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/testing.html#odoo.tests.Form
[niveau]: intermédiaire

### Que signifie `@tagged("post_install", "-at_install")` sur une classe de test ?
- [ ] Le test est désactivé
- [x] Le test s'exécute après l'installation de tous les modules, et non juste après celle de son module
- [ ] Le test ne s'exécute qu'à la désinstallation
- [ ] Le test est exécuté deux fois
> Par défaut, les tests sont `at_install`. `post_install` est utile quand le résultat dépend d'autres modules installés ensuite, ou pour les tests HTTP.
[doc]: Odoo — Tests, sélection par tags | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/testing.html#test-selection
[niveau]: intermédiaire

### Quelle commande lance uniquement les tests du module `cooperative_activity` ?
- [ ] `pytest cooperative_activity`
- [x] `odoo-bin -d test_db -i cooperative_activity --test-tags /cooperative_activity --stop-after-init`
- [ ] `odoo-bin test cooperative_activity`
- [ ] `python -m unittest cooperative_activity`
> `--test-tags` accepte `[-][tag][/module][:classe][.méthode]`. `--test-tags` active implicitement les tests ; `--stop-after-init` arrête le serveur à la fin.
[doc]: Odoo — Tests, lancer les tests | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/testing.html#running-tests
[niveau]: intermédiaire

### Dans Odoo, quel modèle représente une facture client ?
- [ ] `account.invoice`
- [x] `account.move` avec `move_type = "out_invoice"`
- [ ] `sale.invoice`
- [ ] `account.move.line`
> Depuis Odoo 13, factures et écritures sont unifiées dans `account.move`. `account.invoice` est l'ancien modèle (jusqu'à Odoo 12) : attention aux vieux tutoriels.
[doc]: Odoo — Comptabilité, factures clients | https://www.odoo.com/documentation/18.0/fr/applications/finance/accounting/customer_invoices.html
[niveau]: intermédiaire

### Comment Odoo permet-il de suivre la comptabilité de chaque activité d'une coopérative, quand les comptes généraux sont communs ?
- [ ] En créant une société par activité, obligatoirement
- [x] Avec la comptabilité analytique : chaque ligne d'écriture porte une distribution analytique vers un ou plusieurs comptes analytiques (un par activité)
- [ ] Avec un champ texte « activité » sur chaque facture
- [ ] Ce n'est pas possible dans Odoo Community
> Depuis Odoo 16, `analytic_distribution` (JSON `{compte_analytique: pourcentage}`) permet de répartir une ligne entre plusieurs axes. Des rapports par compte analytique donnent alors le résultat par activité.
[doc]: Odoo — Comptabilité analytique | https://www.odoo.com/documentation/18.0/fr/applications/finance/accounting/reporting/analytic_accounting.html
[niveau]: avancé

### Peut-on modifier librement une facture comptabilisée (`state = "posted"`) ?
- [ ] Oui, comme n'importe quel enregistrement
- [x] Non : on corrige par un avoir ou une contre-passation (ou en la remettant en brouillon si la configuration et les droits le permettent), pour garantir la piste d'audit
- [ ] Oui, mais seulement le montant
- [ ] Non, elle est supprimée automatiquement
> L'inaltérabilité des écritures validées est une exigence légale (notamment en France). Un module qui écrit sur des pièces validées doit le faire avec beaucoup de précautions.
[doc]: Odoo — Comptabilité, avoirs | https://www.odoo.com/documentation/18.0/fr/applications/finance/accounting/customer_invoices/credit_notes.html
[niveau]: intermédiaire

### Pourquoi faut-il aussi des droits d'accès pour un assistant (`TransientModel`) ?
- [ ] Ce n'est pas nécessaire
- [x] Parce que depuis Odoo 14 les modèles transitoires sont soumis aux ACL comme les autres : sans ligne d'accès, l'utilisateur ne peut pas ouvrir l'assistant
- [ ] Parce que les assistants sont stockés indéfiniment
- [ ] Parce que les assistants sont publics
> C'est une erreur fréquente lors des migrations depuis des versions anciennes, où les assistants étaient accessibles sans ACL.
[doc]: Odoo — Sécurité, droits d'accès | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/security.html#access-rights
[niveau]: avancé
