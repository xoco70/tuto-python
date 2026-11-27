---
id: odoo-vues
track: odoo
order: 4
title: Vues, actions, menus et QWeb
level: Intermédiaire
summary: Vues list, form, search et kanban, expressions invisible/readonly (17+), boutons, héritage de vues avec xpath, actions de fenêtre et serveur, menus, rapports QWeb et un aperçu d'OWL.
---

Dans Odoo, on n'écrit (presque) pas de HTML ni de JavaScript pour l'interface : on **déclare** des vues en XML, liées à un modèle, et le client web les affiche. L'offre demande HTML/CSS et « idéalement JavaScript » : ils servent surtout pour les **rapports QWeb**, le **site web/portail**, et les rares composants **OWL** personnalisés. L'essentiel du travail quotidien, ce sont les vues XML et leur **héritage**.

## Une vue est un enregistrement

Les vues sont des enregistrements du modèle `ir.ui.view`, chargés depuis les fichiers XML du module :

```xml
<odoo>
    <record id="cooperative_activity_view_list" model="ir.ui.view">
        <field name="name">cooperative.activity.list</field>
        <field name="model">cooperative.activity</field>
        <field name="arch" type="xml">
            <list decoration-muted="state == 'closed'">
                <field name="name"/>
                <field name="entrepreneur_id"/>
                <field name="date_start"/>
                <field name="amount_total" sum="Total"/>
                <field name="state" widget="badge"/>
            </list>
        </field>
    </record>
</odoo>
```

Depuis **Odoo 18**, la vue liste s'écrit `<list>` (et `view_mode="list"`) ; jusqu'à Odoo 17, c'était `<tree>` (et `view_mode="tree"`). Tu rencontreras les deux.

## Vue formulaire

```xml
<record id="cooperative_activity_view_form" model="ir.ui.view">
    <field name="name">cooperative.activity.form</field>
    <field name="model">cooperative.activity</field>
    <field name="arch" type="xml">
        <form>
            <header>
                <button name="action_start" type="object" string="Démarrer"
                        class="btn-primary" invisible="state != 'draft'"/>
                <button name="%(action_close_wizard)d" type="action" string="Clôturer"
                        invisible="state != 'running'" groups="cooperative.group_manager"/>
                <field name="state" widget="statusbar" statusbar_visible="draft,running,closed"/>
            </header>
            <sheet>
                <div class="oe_title">
                    <h1><field name="name" placeholder="Nom de l'activité"/></h1>
                </div>
                <group>
                    <group>
                        <field name="entrepreneur_id"/>
                        <field name="date_start"/>
                    </group>
                    <group>
                        <field name="budget" readonly="state == 'closed'"/>
                        <field name="company_id" groups="base.group_multi_company"/>
                    </group>
                </group>
                <notebook>
                    <page string="Lignes" name="lines">
                        <field name="line_ids">
                            <list editable="bottom">
                                <field name="label"/>
                                <field name="amount"/>
                            </list>
                        </field>
                    </page>
                </notebook>
            </sheet>
            <chatter/>   <!-- Odoo 18 ; avant : <div class="oe_chatter">…</div> -->
        </form>
    </field>
</record>
```

### Visibilité dynamique

Depuis **Odoo 17**, `invisible`, `readonly`, `required` et `column_invisible` acceptent directement une **expression Python** évaluée côté client sur les valeurs de l'enregistrement : `invisible="state != 'draft'"`. Avant Odoo 17, on utilisait `attrs="{'invisible': [('state', '!=', 'draft')]}"` (un domaine) et `states="draft"`. Ces attributs ont été **supprimés** en 17 : c'est l'un des gros chantiers des migrations de modules.

Avant Odoo 17, un champ utilisé dans `attrs` devait être présent dans la vue : tu croiseras beaucoup de `<field name="state" invisible="1"/>` ajoutés pour cette seule raison.

### Boutons

- `type="object"` : appelle la **méthode Python** publique `name` sur l'enregistrement (après l'avoir sauvegardé). La méthode peut renvoyer une action à ouvrir.
- `type="action"` : exécute l'action dont l'id est `name` (`%(xml_id)d` est remplacé par son id numérique).
- `groups="module.group_xmlid"` : visible seulement pour ce groupe. **Attention** : cacher un bouton n'est pas une sécurité, la méthode reste appelable par RPC. Les vérifications doivent aussi être côté serveur.

## Vue recherche

```xml
<record id="cooperative_activity_view_search" model="ir.ui.view">
    <field name="name">cooperative.activity.search</field>
    <field name="model">cooperative.activity</field>
    <field name="arch" type="xml">
        <search>
            <field name="name"/>
            <field name="entrepreneur_id"/>
            <filter name="running" string="En cours" domain="[('state', '=', 'running')]"/>
            <filter name="archived" string="Archivées" domain="[('active', '=', False)]"/>
            <separator/>
            <filter name="group_entrepreneur" string="Entrepreneur·e" context="{'group_by': 'entrepreneur_id'}"/>
        </search>
    </field>
</record>
```

Autres vues : `kanban` (cartes, avec un template QWeb), `calendar`, `pivot`, `graph`, `activity`.

## Héritage de vues

On ne modifie **jamais** la vue d'un autre module : on la **hérite**.

```xml
<record id="res_partner_view_form_inherit_cooperative" model="ir.ui.view">
    <field name="name">res.partner.form.inherit.cooperative</field>
    <field name="model">res.partner</field>
    <field name="inherit_id" ref="base.view_partner_form"/>
    <field name="arch" type="xml">
        <!-- raccourci : localiser un champ par son nom -->
        <field name="vat" position="after">
            <field name="is_entrepreneur"/>
        </field>
        <!-- xpath pour tout le reste -->
        <xpath expr="//notebook" position="inside">
            <page string="Activités" name="cooperative_activities" invisible="not is_entrepreneur">
                <field name="activity_ids"/>
            </page>
        </xpath>
        <xpath expr="//field[@name='website']" position="attributes">
            <attribute name="invisible">is_entrepreneur</attribute>
        </xpath>
    </field>
</record>
```

| `position` | Effet |
| --- | --- |
| `inside` (défaut) | ajoute à la fin de l'élément |
| `after` / `before` | ajoute après / avant l'élément |
| `replace` | remplace l'élément (à éviter : casse les autres héritages qui le ciblent) |
| `attributes` | modifie des attributs de l'élément |
| `move` | déplace un élément (dans un `position="after"` par exemple) |

Bonnes pratiques : cibler par `name` (stable) plutôt que par position (`//group[2]`, fragile) ; préférer `attributes` + `invisible` à `replace` ; si l'expression ne trouve rien, la mise à jour du module **échoue** (c'est voulu).

## Actions et menus

```xml
<record id="cooperative_activity_action" model="ir.actions.act_window">
    <field name="name">Activités</field>
    <field name="res_model">cooperative.activity</field>
    <field name="view_mode">list,form,kanban</field>
    <field name="context">{"search_default_running": 1}</field>
    <field name="domain">[]</field>
    <field name="help" type="html"><p class="o_view_nocontent_smiling_face">Créer une activité</p></field>
</record>

<menuitem id="cooperative_menu_root" name="Coopérative" web_icon="cooperative_activity,static/description/icon.png"/>
<menuitem id="cooperative_activity_menu" name="Activités" parent="cooperative_menu_root"
          action="cooperative_activity_action" sequence="10"/>
```

- `ir.actions.act_window` : ouvre des vues sur un modèle (`target="new"` pour une fenêtre modale, typique des **assistants**).
- `ir.actions.server` : exécute du code Python (utilisable dans le menu Action, ou par une automatisation).
- `ir.actions.report` : génère un rapport (PDF via QWeb).
- `ir.actions.client` : composant JavaScript côté client.
- `search_default_<nom_du_filtre>` dans le contexte active un filtre par défaut ; `default_<champ>` pré-remplit un champ à la création.

Une méthode Python peut renvoyer une action :

```python
def action_view_invoices(self):
    self.ensure_one()
    return {
        "type": "ir.actions.act_window",
        "name": "Factures",
        "res_model": "account.move",
        "view_mode": "list,form",
        "domain": [("partner_id", "=", self.entrepreneur_id.id)],
        "context": {"default_partner_id": self.entrepreneur_id.id},
    }
```

## QWeb : templates et rapports PDF

QWeb est le moteur de templates XML d'Odoo, utilisé pour les rapports PDF, le site web, le portail, les e-mails (avec un rendu proche) et les vues kanban.

```xml
<template id="report_activity_document">
    <t t-call="web.html_container">
        <t t-foreach="docs" t-as="activity">
            <t t-call="web.external_layout">
                <div class="page">
                    <h2 t-field="activity.name"/>
                    <p>Entrepreneur·e : <span t-field="activity.entrepreneur_id"/></p>
                    <p t-if="activity.state == 'closed'" class="text-muted">Activité clôturée</p>
                    <table class="table table-sm">
                        <tr t-foreach="activity.line_ids" t-as="line">
                            <td t-out="line.label"/>
                            <td class="text-end" t-field="line.amount"
                                t-options="{'widget': 'monetary', 'display_currency': activity.currency_id}"/>
                        </tr>
                    </table>
                </div>
            </t>
        </t>
    </t>
</template>
```

| Directive | Rôle |
| --- | --- |
| `t-if`, `t-elif`, `t-else` | conditions |
| `t-foreach="…" t-as="x"` | boucle (avec `x_index`, `x_first`, `x_last`…) |
| `t-out` | affiche une valeur **échappée** (remplace `t-esc`, déprécié) |
| `t-field` | affiche un champ d'enregistrement avec son formatage (dates, montants, Many2one) |
| `t-set`, `t-value` | variables |
| `t-call` | inclut un autre template |
| `t-att-<attr>`, `t-attf-<attr>` | attributs dynamiques |

Le rendu PDF utilise **wkhtmltopdf** (version patchée recommandée) à partir du HTML. Les styles reposent sur **Bootstrap** : d'où l'utilité du HTML/CSS.

## OWL en deux mots

Le client web est écrit avec **OWL** (*Odoo Web Library*), un framework à composants inspiré de React/Vue (composants en classes JavaScript, templates QWeb, hooks `useState`, `onWillStart`). On s'en sert pour des **widgets de champ** personnalisés ou des actions client. Les fichiers JS/SCSS/XML sont déclarés dans la clé `assets` du manifeste (`web.assets_backend`). Pour un module de gestion, c'est rare : commence toujours par voir si une vue standard et un widget existant suffisent.

<!-- QUIZ -->

### Dans quel modèle sont stockées les vues d'Odoo ?
- [ ] `ir.model`
- [x] `ir.ui.view`
- [ ] `ir.actions.act_window`
- [ ] Elles ne sont pas stockées, Odoo lit les fichiers XML à chaque requête
> Les fichiers XML du module créent des enregistrements `ir.ui.view` à l'installation et à la mise à jour. C'est pourquoi une modification de vue nécessite `-u` (ou `--dev=xml`).
[doc]: Odoo — Enregistrements de vues | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_records.html
[niveau]: facile

### Comment s'écrit la balise racine de la vue liste à partir d'Odoo 18 ?
- [ ] `<tree>`
- [x] `<list>`
- [ ] `<table>`
- [ ] `<grid>`
> `<tree>` a été renommé `<list>` en Odoo 18 (et `view_mode="tree"` en `"list"`). Le code des versions antérieures utilise `<tree>`.
[doc]: Odoo — Architectures des vues, list | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_architectures.html#list
[niveau]: facile

### Comment masquer un bouton quand l'état n'est pas « brouillon », en Odoo 17 et suivants ?
- [ ] `attrs="{'invisible': [('state', '!=', 'draft')]}"`
- [ ] `states="draft"`
- [x] `invisible="state != 'draft'"`
- [ ] `t-if="state == 'draft'"`
> Odoo 17 a supprimé `attrs` et `states` au profit d'expressions directes dans `invisible`, `readonly`, `required`. Migrer ces attributs est l'une des tâches classiques du passage en 17.
[doc]: Odoo — Architectures des vues, attributs dynamiques | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_architectures.html#form
[niveau]: intermédiaire

### Que fait un bouton `type="object" name="action_start"` ?
- [ ] Il ouvre l'action d'identifiant `action_start`
- [x] Il sauvegarde l'enregistrement puis appelle la méthode Python `action_start` du modèle
- [ ] Il exécute du JavaScript
- [ ] Il crée un objet `action_start`
> La méthode reçoit l'enregistrement dans `self` et peut renvoyer un dict d'action à ouvrir. Elle doit être publique (pas de `_` initial).
[doc]: Odoo — Architectures des vues, button | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_architectures.html#form-button
[niveau]: facile

### Un bouton est protégé par `groups="cooperative.group_manager"`. Est-ce suffisant pour empêcher un autre utilisateur d'exécuter l'action ?
- [ ] Oui, le bouton est invisible
- [x] Non : la méthode reste appelable par RPC ; il faut aussi vérifier les droits côté serveur (ACL, règles, ou contrôle dans la méthode)
- [ ] Oui, Odoo bloque les appels RPC des méthodes de boutons cachés
- [ ] Non, `groups` ne fonctionne pas sur les boutons
> L'interface n'est pas une barrière de sécurité. Pour une action sensible : `if not self.env.user.has_group(...)` raise `AccessError`, ou des droits d'accès adaptés.
[doc]: Odoo — Sécurité, pièges courants | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/security.html#security-pitfalls
[niveau]: avancé

### Comment ajouter un champ juste après le champ `vat` dans la fiche partenaire, depuis ton module ?
- [ ] Modifier `base/views/res_partner_views.xml`
- [x] Créer une vue avec `inherit_id` vers la vue d'origine et `<field name="vat" position="after">…</field>`
- [ ] Créer une nouvelle vue formulaire complète
- [ ] Ajouter le champ dans le manifeste
> L'héritage de vue modifie la vue existante sans toucher au module d'origine. Modifier le code d'un autre module serait perdu à la prochaine mise à jour.
[doc]: Odoo — Héritage de vues | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_records.html#inheritance
[niveau]: facile

### Pourquoi éviter `position="replace"` dans un héritage de vue ?
- [ ] Parce qu'il est déprécié
- [x] Parce qu'il supprime l'élément d'origine : les autres modules qui le ciblent dans leurs propres héritages échouent
- [ ] Parce qu'il est plus lent
- [ ] Parce qu'il ne fonctionne qu'avec xpath
> Pour cacher un élément, mieux vaut `position="attributes"` avec `invisible`. L'élément reste présent pour les autres héritages.
[doc]: Odoo — Héritage de vues, positions | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_records.html#inheritance
[niveau]: intermédiaire

### Que se passe-t-il si l'expression `xpath` d'une vue héritée ne trouve aucun élément ?
- [ ] L'héritage est ignoré silencieusement
- [x] Une erreur est levée au chargement de la vue (la mise à jour du module échoue)
- [ ] L'élément est ajouté à la fin de la vue
- [ ] Odoo crée l'élément manquant
> C'est un garde-fou : une vue parente modifiée (par une migration ou un autre module) est détectée tout de suite plutôt que de produire une interface incohérente.
[doc]: Odoo — Héritage de vues | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_records.html#inheritance
[niveau]: intermédiaire

### Quelle est la cible la plus robuste pour un `xpath` ?
- [ ] `//group[2]/field[3]`
- [x] `//field[@name='website']`
- [ ] `//div[5]`
- [ ] `/form/sheet/group/group[1]`
> Les noms de champs et les attributs `name` des pages/groupes sont stables. Les positions changent dès qu'un autre module ajoute un élément.
[doc]: Odoo — Héritage de vues | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_records.html#inheritance

### Quel type d'action ouvre des vues liste/formulaire sur un modèle ?
- [ ] `ir.actions.server`
- [x] `ir.actions.act_window`
- [ ] `ir.actions.report`
- [ ] `ir.actions.client`
> `act_window` définit le modèle, les modes de vue, le domaine et le contexte. `target="new"` l'ouvre en fenêtre modale (assistants).
[doc]: Odoo — Actions, fenêtre | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/actions.html#window-actions-ir-actions-act-window
[niveau]: facile

### Que fait `{"search_default_running": 1}` dans le contexte d'une action ?
- [ ] Il filtre côté serveur sans possibilité de retirer le filtre
- [x] Il active par défaut le filtre `running` de la vue recherche, que l'utilisateur peut retirer
- [ ] Il crée un enregistrement avec `running=1`
- [ ] Il trie par `running`
> À l'inverse, le `domain` de l'action est imposé et invisible. De même, `default_<champ>` pré-remplit les nouveaux enregistrements.
[doc]: Odoo — Actions, fenêtre | https://www.odoo.com/documentation/18.0/fr/developer/reference/backend/actions.html#window-actions-ir-actions-act-window
[niveau]: intermédiaire

### Dans un template QWeb, quelle directive affiche une valeur échappée (remplaçant `t-esc`) ?
- [ ] `t-raw`
- [x] `t-out`
- [ ] `t-print`
- [ ] `t-value`
> `t-out` échappe le texte (sauf s'il est marqué comme sûr avec `Markup`). `t-esc` est déprécié, `t-raw` supprimé.
[doc]: Odoo — QWeb, données de sortie | https://www.odoo.com/documentation/18.0/fr/developer/reference/frontend/qweb.html#data-output
[niveau]: intermédiaire

### Quelle différence entre `t-field` et `t-out` dans un rapport ?
- [ ] Aucune
- [x] `t-field` s'applique à un champ d'enregistrement et le formate selon son type (montant avec devise, date localisée, nom d'un Many2one) ; `t-out` affiche une expression brute
- [ ] `t-field` n'échappe pas le HTML
- [ ] `t-out` ne fonctionne que dans le site web
> `t-field="line.amount"` avec `t-options` permet de choisir le widget (monetary, date…). Pour une valeur calculée dans le template, `t-out`.
[doc]: Odoo — QWeb, rendu des champs | https://www.odoo.com/documentation/18.0/fr/developer/reference/frontend/qweb.html
[niveau]: intermédiaire

### Quel outil transforme le HTML des rapports QWeb en PDF ?
- [ ] LibreOffice
- [ ] Chromium
- [x] wkhtmltopdf
- [ ] ReportLab
> Odoo génère du HTML puis appelle wkhtmltopdf (la version « with patched qt » est recommandée, sinon en-têtes et pieds de page posent problème).
[doc]: Odoo — Installation, dépendances (wkhtmltopdf) | https://www.odoo.com/documentation/18.0/fr/administration/on_premise/source.html
[niveau]: intermédiaire

### Sur quel framework JavaScript repose le client web d'Odoo ?
- [ ] React
- [ ] jQuery uniquement
- [x] OWL (Odoo Web Library)
- [ ] Angular
> OWL est un framework à composants (classes, hooks, templates QWeb) développé par Odoo. Les fichiers sont déclarés dans la clé `assets` du manifeste.
[doc]: Odoo — Framework OWL | https://www.odoo.com/documentation/18.0/fr/developer/reference/frontend/owl_components.html
[niveau]: facile

### Que fait `editable="bottom"` sur la liste d'un One2many dans un formulaire ?
- [ ] Il place la liste en bas du formulaire
- [x] Il permet de saisir les lignes directement dans la liste, les nouvelles lignes étant ajoutées en bas, sans ouvrir de fenêtre
- [ ] Il rend seulement la dernière ligne modifiable
- [ ] Il trie la liste par ordre décroissant
> Sans `editable`, cliquer sur une ligne ouvre un formulaire modal. `editable="top"` ajoute les nouvelles lignes en haut. Typique pour des lignes de facture ou de budget.
[doc]: Odoo — Architectures des vues, list | https://www.odoo.com/documentation/18.0/fr/developer/reference/user_interface/view_architectures.html#list
[niveau]: facile
