# Classe Magique sur une tablette dédiée

La tablette accède à la classe de l'élève par le formulaire du site. Une fois la session établie, le lanceur ouvre `/tablette` avec une liaison locale aléatoire. La liaison ne donne aucun droit côté serveur. Les autres navigateurs conservent leurs parcours habituels.

## Première ouverture

Garder Internet jusqu’à **À jour**. La classe utilise les composants et la sélection habituels de la plateforme. Une fois la préparation terminée, la même entrée ouvre aussi la classe sans connexion. **Images à compléter** signifie que les activités illustrées ont encore besoin du réseau. **En ligne uniquement** indique que la préparation locale n’a pas abouti.

La copie est limitée à l’élève associé, à la durée restante de sa session signée (sept jours au maximum) et à la période de travail. Une première connexion est nécessaire à chaque changement de période. Les paramètres du serveur sont relus à l’ouverture, au retour d’Internet et régulièrement sur l’écran de classe. Une nouvelle compilation s’applique hors de l’activité en cours.

## Ce qui reste accessible

Les exercices progressifs, les séries préparées ou générées par les mêmes fonctions que sur le site et le parcours de la période s’ouvrent à partir des ressources présentes. La messagerie, les devoirs, le cahier, les données de groupe et les activités qui nécessitent un service distant demandent Internet. Les pictogrammes publics de la liste imagée sont téléchargés sans identifiant. Les portraits des élèves restent en ligne.

Le service worker est limité à `/tablette`. Le cache public ne reçoit que la page de démarrage anonyme et les fichiers de compilation. La préparation conserve la dernière page complète en cas de coupure. Les réglages utiles et les résultats à transmettre résident séparément dans le stockage local du profil. Utiliser un appareil dédié. La suppression des données du navigateur ou de l’application peut effacer les résultats en attente.

## Transmission des résultats

Chaque séance évaluée terminée est enregistrée avec un identifiant unique et son heure de fin. Si le serveur ne confirme pas la réception, la transmission est réessayée au retour du réseau ou à la prochaine ouverture avec le même compte. La transaction existante évite de doubler le résultat et les récompenses. Attendre la disparition de l’indication **résultat à envoyer** avant de changer de compte ou d’effacer les données. Un avertissement de stockage exige de garder la page ouverte et de rétablir le réseau.

## Contrôles de livraison

- Vérifier le paramétrage existant de la session sur l’hébergement. `GET /api/tablette` annonce uniquement la version du protocole. Les requêtes de synchronisation nécessitent la session signée du compte.
- Exécuter `npm run typecheck`, `npm test` et `npm run build`.
- Avec Playwright et Chromium disponibles, exécuter `node scripts/verify-tablet.cjs` puis `node scripts/verify-tablet.cjs --catalogue`. Si nécessaire, indiquer le chemin du module Playwright dans `PLAYWRIGHT_MODULE`.
- Les essais utilisent exclusivement le serveur local de test, des données fictives et des images simulées. Vérifier également l’ouverture réelle sur l’appareil, avec une préparation complète puis une coupure, sans répondre à une question sur un compte d’élève.
