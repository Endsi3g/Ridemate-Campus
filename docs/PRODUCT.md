# Product Specification — RideMate Campus

## 1. Mission & Positionnement

**RideMate Campus** est une plateforme gratuite, bilingue (**FR / EN**) et sans commission dédiée au covoiturage entre étudiants d'universités, de cégeps et de centres de formation du Québec.

- **Cadre légal Québec (SAAQ / Loi sur les transports)** : covoiturage **non lucratif** strict — aucun paiement dans l'application, uniquement un estimateur transparent et non contractuel de partage des frais d'essence.
- **Confidentialité (Loi 25 du Québec)** : zéro exposition de courriel ou téléphone sur les profils publics, messagerie interne, export JSON complet des données et droit à l'effacement en 1 clic.

---

## 2. Personas Clés (et Comptes Démo Intégrés)

| Persona | Rôle | Contexte québécois | Objectif principal |
|---|---|---|---|
| **Alex Roy** | Passager & Conducteur | Étudiant UdeM (`alex.roy@umontreal.ca`) | Trouver un départ matinal Rive-Sud → UdeM, réserver 1 place et publier ses retours |
| **Camille Tremblay** | Conductrice vérifiée | Étudiante UdeM (`camille.tremblay@umontreal.ca`), Honda Civic 2022 | Publier ses corridors hebdomadaires, accepter les demandes en 1 clic, gérer les places |
| **Nadia Ouellet** | Passagère régulière | Étudiante Concordia (`nadia.ouellet@concordia.ca`) | Filtrer par campus/horaire, sauvegarder des trajets et coordonner le point de rencontre |
| **Admin Modération** | Modérateur sécurité | Compte administrateur campus | Examiner les signalements (< 24 h SLA), marquer *examiné* / *résolu* et protéger la communauté |
| **Visiteur** | Découverte libre | Non connecté | Explorer les offres, planifier sur carte A→B et comprendre la valeur avant l'inscription |

---

## 3. Parcours Utilisateurs End-to-End

1. **Découverte & Recherche (`/`, `/offers`, `/planner`)** : saisie rapide A→B, swap, filtres URL (campus, date, créneau, places, préférences, tri), aperçu carte sans saut caméra.
2. **Décision de confiance (`/offers/[id]`, `/drivers/[id]`)** : tracé routier réel, conducteur vérifié + avis liés à des trajets complétés, partage d'essence indicatif SAAQ, export `.ics`, partage de lien.
3. **Cycle de réservation (`/offers/[id]/contact` → `/messages`)** : demande structurée (places + point de rencontre + message) → carte interactive *Accepter / Refuser / Annuler* → décrémentation atomique des places → passage auto en `full` à 0 → annulation précoce (> 2h) vs tardive (≤ 2h) avec restitution de place → achèvement & avis vérifié unique.
4. **Publication & Pilotage Conducteur (`/publish` → `/my-offers`)** : wizard 1 colonne avec brouillon auto, aller-retour lié, récurrence `Lun–Ven`, stepper de places `- / +`, compteur de demandes en attente, Republier en 1 clic.
5. **Sécurité & Loi 25 (`/report`, `/profile`, `/legal`)** : signalement contextualisé avec ressources 911/811/Sécurité Campus, blocage bilatéral avec confirmation, export JSON Loi 25, suppression de compte.

---

## 4. Critères de Succès Produit

- **Compréhension < 5 s** : un nouvel utilisateur répond immédiatement aux 4 questions (*Où suis-je ? Que puis-je faire ? Quelle est l'action suivante ? Que va-t-il se passer ?*).
- **Zéro assistance requise** : un évaluateur réalise un cycle complet Passager → Conducteur → Réservation acceptée → Avis vérifié en mode mock autonome.
- **Zéro dead end** : chaque état vide, filtré sans résultat, hors ligne ou erreur offre un chemin de sortie clair.
