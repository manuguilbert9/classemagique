# Classe Magique sur une tablette dédiée

Sur une tablette associée, se connecter avec le formulaire habituel. Le lanceur ouvre `/tablette` avec une liaison locale aléatoire. Cette liaison ne donne aucun droit côté serveur. Les autres navigateurs utilisent le site habituel.

## Première ouverture

Garder Internet jusqu’à **À jour**. Vérifier le prénom et la semaine. Les activités ouvertes par le professeur sont les mêmes que dans « Mes entraînements ». **En ligne uniquement** indique que la préparation locale n’a pas abouti. En cas de difficulté, rétablir le réseau puis actualiser.

La copie se limite aux semaines ouvertes pour le compte associé, à la durée restante de sa session signée (sept jours au maximum) et à la période de travail. Une première connexion est nécessaire à la rentrée. Hors connexion, la tablette permet de reprendre les semaines déjà reçues. Se reconnecter pour la nouvelle semaine ou pour recevoir les changements du professeur. Une nouvelle compilation et les changements de sélection attendent la sortie de l’activité. L’expiration de la session, un changement de période ou le refus d’accès imposent de se reconnecter.

## Ce qui reste accessible

Les textes, les cartes, les exercices de maths et leurs outils peuvent fonctionner sans réseau. Les voix dépendent des langues installées sur l’appareil. La messagerie, les devoirs et le cahier demandent Internet. Les anciens exercices sont réservés aux archives sur le compte de l’enseignant.

Le service worker est limité à `/tablette`. Le cache public ne reçoit que la page de démarrage anonyme et les fichiers de compilation. La préparation conserve la dernière page complète en cas de coupure. La sélection individuelle et les anciens résultats à transmettre résident séparément dans le stockage local du profil. Utiliser un appareil dédié. Les consignes et les modèles stockés sont lisibles sur l’appareil.

## Essais et anciens résultats

Les réponses aux ateliers restent dans la séance. Un élève peut fermer l’atelier et le refaire. Les exercices de P3 n’attribuent ni note ni récompense. Une coupure seule laisse la réponse en cours à l’écran. Un redémarrage rouvre le menu.

Les résultats antérieurs en attente gardent leur identifiant et leur date de fin. Au retour du réseau ou à la prochaine ouverture avec le même compte, la transaction existante évite de doubler le résultat et les récompenses. Attendre la disparition de l’indication **résultat à envoyer** avant de changer de compte ou d’effacer les données. Un avertissement de stockage exige de garder la page ouverte et de rétablir le réseau.

## Contrôles de livraison

- Vérifier le paramétrage existant de la session et des trois parties de la sélection privée de P3. `GET /api/tablette` annonce uniquement la version du protocole. Les requêtes de synchronisation nécessitent la session signée du compte.
- Exécuter `npm run typecheck`, `npm test` et `npm run build`.
- Avec Playwright et Chromium disponibles, exécuter `node scripts/verify-tablet.cjs` puis `node scripts/verify-tablet.cjs --catalogue`. Si nécessaire, indiquer le chemin du module Playwright dans `PLAYWRIGHT_MODULE` et le navigateur dans `PLAYWRIGHT_CHANNEL`.
- Les essais utilisent exclusivement le serveur local de test et des données fictives. Ils vérifient l’ouverture hors ligne, l’absence du catalogue ancien, une interruption pendant la saisie, une transmission répétée et un changement d’appareil. Sur la tablette de la classe, contrôler également la préparation puis une coupure, sans répondre sur un compte d’élève.
