# Au taf

PWA de to-do list et de rappels pour le travail : tâches classées par importance puis priorité, donneur d'ordre, deadlines et rappels push qui montent en intensité jusqu'à ce que la tâche soit cochée.

## Stack

- Next.js (App Router), TypeScript, pnpm
- Neon PostgreSQL via `@neondatabase/serverless` : les tables sont créées automatiquement au premier appel, aucune migration
- Notifications Web Push (`web-push`) : les clés VAPID sont générées et stockées en base au premier lancement
- Accès par code PIN (4 chiffres), sans compte

## Déploiement sur Vercel

1. Importer le dépôt dans Vercel.
2. Onglet **Storage** → relier une base **Neon** au projet. La variable `DATABASE_URL` est injectée automatiquement.
3. Déployer. Au premier lancement, l'app demande de choisir le code PIN.

Aucune autre variable d'environnement n'est nécessaire.

## Rappels

`/api/rappels` envoie les rappels dus. Il est sans risque de l'appeler souvent : un même rappel n'est jamais envoyé deux fois, et un rappel manqué depuis plus de 20 minutes est abandonné.

- Quand l'app est ouverte, elle appelle cette route toutes les minutes.
- Pour recevoir les rappels app fermée, il faut que quelque chose appelle `/api/rappels` régulièrement (toutes les 5 à 10 minutes).

Rythme selon l'intensité de la tâche :

| Intensité  | J-3 / J-1                | Jour J (dès 8 h) | En retard |
|------------|--------------------------|------------------|-----------|
| Doux       | 9:00, et la veille 18:00 | toutes les 2 h   | toutes les heures |
| Intensif   | 9:00, et la veille 18:00 | toutes les heures | toutes les 15 min |
| Sans pitié | 9:00, et la veille 18:00 | toutes les 30 min | toutes les 10 min |

Silence la nuit (23:00 – 07:00) et récap du matin (8:00) réglables dans l'app.

## Ajout vocal

Le bouton micro utilise la reconnaissance vocale du navigateur (français). Si elle n'est pas disponible, on dicte avec le micro du clavier de l'iPhone. La phrase est analysée sur l'appareil : tâche, client enregistré, date et heure (« demain à 16h », « jeudi », « le 15 décembre », « dans 2 heures »), importance (« important », « critique ») et priorité (« urgent », « pas pressé »).

## Installation sur iPhone

iOS 16.4 ou plus. Ouvrir le site dans Safari → Partager → « Sur l'écran d'accueil », puis ouvrir l'app et activer les notifications dans Réglages.

## Connecteur Claude (MCP)

Au taf expose un serveur MCP sur `/api/mcp/<clé>` (transport Streamable HTTP, sans état). La clé est créée au premier affichage de **Réglages → Claude**, où l'on copie le lien complet ; « Nouveau lien » invalide l'ancien.

Dans Claude : Réglages → Connecteurs → Ajouter un connecteur personnalisé, puis coller le lien.

| Outil | Rôle |
|---|---|
| `lister_taches` | Tâches en cours (option : terminées, recherche), avec blocages et retards |
| `lister_clients` | Clients enregistrés |
| `creer_tache` | Ajoute une tâche (client créé si besoin), refuse les doublons proches sauf `forcer` |
| `modifier_tache` | Modifie une tâche ; repousser la deadline compte comme un report |
| `terminer_tache` | Coche une tâche et signale ce qu'elle débloque |
| `envoyer_notification` | Push personnalisé (respecte le silence de nuit) |

Chaque ajout, modification ou tâche cochée par Claude envoie une notification. Les tâches ajoutées par Claude portent le badge « Ajoutée par Claude ». Une tâche peut être « bloquée par » une autre : elle passe après dans la liste tant que la première n'est pas finie.
