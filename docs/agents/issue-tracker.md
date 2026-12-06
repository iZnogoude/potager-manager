# Gestionnaire de tickets : GitHub

Les tickets de ce dépôt vivent dans les GitHub Issues de `iZnogoude/potager-manager`.
Toutes les opérations passent par la CLI `gh`. Les exigences, elles, ont pour
référence le cahier des charges `docs/cdc.md` (voir plus bas).

## Conventions

- **Créer un ticket** : `gh issue create --title "..." --body "..."`. Utiliser un heredoc pour les corps sur plusieurs lignes.
- **Lire un ticket** : `gh issue view <numéro> --comments`, en filtrant les commentaires avec `jq` et en récupérant aussi les étiquettes.
- **Lister les tickets** : `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` avec les filtres `--label` et `--state` adaptés.
- **Commenter un ticket** : `gh issue comment <numéro> --body "..."`
- **Ajouter / retirer une étiquette** : `gh issue edit <numéro> --add-label "..."` / `--remove-label "..."`
- **Fermer** : `gh issue close <numéro> --comment "..."`

Le dépôt se déduit de `git remote -v` ; `gh` le fait tout seul quand il est lancé dans le clone.

## Les PR comme surface de tri

**PR comme surface de demande : non.** _(Passer à `oui` si ce dépôt traite les PR externes comme des demandes de fonctionnalité ; `/triage` lit ce réglage.)_

Avec `oui`, les PR suivent les mêmes étiquettes et états que les tickets, avec les équivalents `gh pr` :

- **Lire une PR** : `gh pr view <numéro> --comments` et `gh pr diff <numéro>` pour le diff.
- **Lister les PR externes à trier** : `gh pr list --state open --json number,title,body,labels,author,authorAssociation,comments`, puis ne garder que les `authorAssociation` valant `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR` ou `NONE` (écarter `OWNER`/`MEMBER`/`COLLABORATOR`).
- **Commenter / étiqueter / fermer** : `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub partage une seule numérotation entre tickets et PR : un `#42` seul peut désigner l'un ou l'autre. Lever l'ambiguïté avec `gh pr view 42`, puis `gh issue view 42` si ce n'est pas une PR.

## Quand un skill dit « publier dans le gestionnaire de tickets »

Créer un ticket GitHub. Règles propres à ce dépôt :

- **Le CDC fait foi.** `docs/cdc.md` porte les exigences numérotées (F0.x, F1.x, F2.x),
  les défauts (Dx) et la feuille de route par lots. Une spec ou un ticket **renvoie à
  ces numéros** au lieu de recopier l'exigence, et indique son lot.
- **Une spec qui tranche quelque chose de nouveau** (exigence ajoutée, modifiée ou
  abandonnée, décision) met aussi à jour `docs/cdc.md` (section concernée et décisions
  datées en section 10), dans la même série de modifications. En cas d'écart entre un
  ticket et le CDC, le CDC fait foi.
- **Dépôt public** : aucune donnée personnelle (nom, adresse, coordonnées du terrain du
  mainteneur) dans un ticket ou un commentaire.
- **Données de jardinage** : toute valeur citée dans un ticket (date, espacement,
  association, seuil) porte sa source et son niveau de preuve (exigence « Fiabilité des
  conseils », section 5 du CDC).

## Quand un skill dit « récupérer le ticket concerné »

Lancer `gh issue view <numéro> --comments`.

## Opérations de wayfinding

Utilisées par `/wayfinder`. La **carte** est un ticket unique, dont les tickets **enfants** sont les tâches.

- **Carte** : un ticket unique étiqueté `wayfinder:map`, dont le corps contient les sections Notes / Décisions prises / Brouillard. `gh issue create --label wayfinder:map`.
- **Ticket enfant** : un ticket relié à la carte comme sous-ticket GitHub (`gh api` sur l'endpoint des sous-tickets). Si les sous-tickets ne sont pas activés, ajouter l'enfant à une liste de tâches dans le corps de la carte et mettre `Part of #<carte>` en tête du corps de l'enfant. Étiquettes : `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Une fois pris, le ticket est assigné au développeur qui le mène.
- **Blocage** : les **dépendances natives de tickets** GitHub, qui sont la représentation de référence, visible dans l'interface. Ajouter un lien avec `gh api --method POST repos/<owner>/<repo>/issues/<enfant>/dependencies/blocked_by -F issue_id=<id-bdd-du-bloquant>`, où `<id-bdd-du-bloquant>` est l'**identifiant numérique en base** du ticket bloquant (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`), _pas_ son `#numéro` ni son `node_id`. GitHub expose `issue_dependencies_summary.blocked_by` (bloquants encore ouverts uniquement, c'est le verrou réel). Si les dépendances ne sont pas disponibles, se rabattre sur une ligne `Blocked by: #<n>, #<n>` en tête du corps de l'enfant. Un ticket est débloqué quand tous ses bloquants sont fermés.
- **Requête de frontière** : lister les enfants ouverts de la carte (`gh issue list --state open`, limité aux sous-tickets / à la liste de tâches de la carte), écarter ceux qui ont un bloquant ouvert (`issue_dependencies_summary.blocked_by > 0`, ou un ticket ouvert dans la ligne `Blocked by`) ou un assigné ; le premier dans l'ordre de la carte l'emporte.
- **Prise** : `gh issue edit <n> --add-assignee @me`, première écriture de la session.
- **Résolution** : `gh issue comment <n> --body "<réponse>"`, puis `gh issue close <n>`, puis ajouter un pointeur de contexte (résumé + lien) dans la section Décisions prises de la carte.
