# Docs du domaine

Comment les skills d'ingénierie doivent utiliser la documentation du domaine de ce dépôt quand ils explorent le code.

## Avant d'explorer, lire

- **`CONTEXT.md`** à la racine du dépôt, ou
- **`CONTEXT-MAP.md`** à la racine s'il existe : il pointe vers un `CONTEXT.md` par contexte. Lire chacun de ceux qui concernent le sujet.
- **`docs/adr/`** : lire les ADR qui touchent la zone dans laquelle on s'apprête à travailler. Dans un dépôt multi-contextes, regarder aussi `src/<contexte>/docs/adr/` pour les décisions propres à un contexte.

Si l'un de ces fichiers n'existe pas, **continuer sans rien dire**. Ne pas signaler son absence ; ne pas proposer de le créer d'avance. Le skill `/domain-modeling` (appelé via `/grill-with-docs` et `/improve-codebase-architecture`) les crée au fil de l'eau, quand des termes ou des décisions sont réellement tranchés.

## Arborescence

Dépôt à un seul contexte (le cas de ce dépôt) :

```
/
├── CONTEXT.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Dépôt multi-contextes (présence de `CONTEXT-MAP.md` à la racine) :

```
/
├── CONTEXT-MAP.md
├── docs/adr/                          ← décisions valables pour tout le système
└── src/
    ├── ordering/
    │   ├── CONTEXT.md
    │   └── docs/adr/                  ← décisions propres au contexte
    └── billing/
        ├── CONTEXT.md
        └── docs/adr/
```

## Employer le vocabulaire du glossaire

Quand une production nomme un concept du domaine (titre de ticket, proposition de refactor, hypothèse, nom de test), employer le terme tel qu'il est défini dans `CONTEXT.md`. Ne pas glisser vers des synonymes que le glossaire écarte explicitement.

Si le concept dont on a besoin n'est pas encore dans le glossaire, c'est un signal : soit on invente un vocabulaire que le projet n'utilise pas (à reconsidérer), soit il y a un vrai manque (à noter pour `/domain-modeling`).

## Signaler les conflits avec une ADR

Si une production contredit une ADR existante, le signaler explicitement plutôt que de passer outre en silence :

> _Contredit l'ADR-0007 (commandes en event sourcing), mais mérite d'être rouvert parce que…_
