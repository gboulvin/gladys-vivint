# Vivint

Alarme Vivint pour Gladys : armer et désarmer le panneau, capteurs d'ouverture et de mouvement, serrures, thermostats et vignettes des caméras.

## Fonctionnement

Vivint n'a pas d'API locale : l'intégration utilise le **cloud Vivint** (le même service que l'application Vivint et l'intégration Home Assistant [ha-vivint](https://github.com/natekspencer/ha-vivint)). Le service est disponible aux **États-Unis et au Canada**.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Vivint** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur.

## Configuration

1. Obtenez un **jeton d'actualisation** OAuth de votre compte Vivint (celui que l'intégration Home Assistant conserve après sa connexion, MFA comprise) et collez-le dans le champ **Jeton d'actualisation**. Utilisez si possible un utilisateur Vivint dédié.
2. Choisissez l'**intervalle de rafraîchissement** (60 s par défaut, 30 s minimum).
3. Enregistrez. Vivint renouvelle le jeton à chaque usage : l'intégration garde le plus récent dans son volume privé. Ne collez un nouveau jeton que si l'état de connexion signale un problème.

## Appareils

Ouvrez l'onglet **Découverte** et ajoutez ce que vous voulez :

- **Alarme** (une par partition) : interrupteurs `Armée absent` et `Armée présent` (éteindre = désarmer) et indicateur `Alarme déclenchée` en lecture seule.
- **Serrures** : verrouillage/déverrouillage, batterie faible.
- **Thermostats** : température, humidité et température cible (consigne de chauffage, de refroidissement en mode froid).
- **Capteurs** : ouverture (porte/fenêtre) et mouvement, batterie faible. Les autres types (eau, gel...) ne sont pas encore exposés.
- **Caméras** : dernière vignette (une image, pas un flux vidéo).

## Scènes et tableaux de bord

Déclencheurs : **État de l'alarme modifié** (filtre par alarme et nouvel état), **Capteur déclenché**, **Serrure modifiée**, **Appareil hors ligne**.

Actions : **Armer l'alarme** (absent ou présent), **Désarmer l'alarme** (un panneau ou tous, renvoie le nombre commandé) et **Actualiser Vivint maintenant**.

Widget **Alarme Vivint** : état de l'alarme, tuiles des serrures en direct et boutons armer/désarmer.

## Limites

L'armement passe par l'endpoint REST du cloud que Vivint garde pour la compatibilité. Les températures de l'API sont lues en °F. Les deux reposent sur le code de l'intégration Home Assistant et n'ont pas encore été vérifiés sur un vrai panneau : signalez toute différence.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-vivint/issues).
