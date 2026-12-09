# Product Specification — RideMate CSSDA

## 1. Mission & Positionnement

**RideMate CSSDA** est une plateforme **100 % gratuite (0 \$)**, bilingue (**FR / EN**) et privée, dédiée au covoiturage entre les élèves et le personnel des **20 établissements du Centre de services scolaire des Affluents (CSSDA)** (Repentigny, Terrebonne, Mascouche, L'Assomption, Charlemagne, L'Épiphanie).

- **Accès strictement fermé** : seuls les courriels `@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca` et `@cssda.gouv.qc.ca` sont acceptés. Les inscriptions initiales passent par **Microsoft Teams** ; zéro connexion Google/Apple.
- **Cadre non lucratif (SAAQ)** : aucun échange d'argent, aucune commission et aucun prix affiché dans l'application.
- **Confidentialité (Loi 25 du Québec)** : zéro exposition de courriel ou téléphone, 4 contrôles de visibilité sur `/profile`, messagerie interne en temps réel, export JSON complet et suppression de compte en 1 clic.

---

## 2. Personas Clés (Comptes Pilotes & Démo)

| Persona | Rôle | Établissement CSSDA | Objectif principal |
|---|---|---|---|
| **Alex Roy** | Passager & Conducteur | CFP des Riverains (`alex.roy@ele.cssda.gouv.qc.ca`) | Trouver un trajet depuis la gare Exo Repentigny, gérer ses favoris et publier ses retours |
| **Camille Tremblay** | Conductrice vérifiée | CFP des Moulins — Terrebonne (`camille.tremblay@cssda.gouv.qc.ca`) | Publier ses trajets récurrents, accepter les demandes, promouvoir la liste d'attente et lancer le cockpit live |
| **Nadia Ouellet** | Passagère régulière | É.S. Félix-Leclerc (`nadia.ouellet@ele.cssda.gouv.qc.ca`) | Filtrer les départs, rejoindre une liste d'attente si complet et discuter en direct |
| **Admin CSSDA** | Modérateur sécurité | `admin@cssda.gouv.qc.ca` | Examiner les signalements, mettre à jour leur statut et protéger la communauté |
| **Visiteur** | Découverte publique | Non connecté | Consulter la vitrine `/` (CFP des Riverains, fonctionnement, établissements) puis se connecter sur `/auth` |

---

## 3. Parcours Utilisateurs End-to-End

1. **Accueil & Authentification (`/`, `/auth`)** : découverte publique sans aucune PII d'élève, connexion par courriel CSSDA + code OTP à 6 chiffres (Resend, délai anti-spam 45 s), inscription via Teams, ou bouton séparé **Compte démo** pour les tests.
2. **Recherche & Carte (`/trajets`, `/trajets/[id]`, `/planner`)** : combobox interactive sans accents (`CssdaPlaceCombobox`), filtres URL, carte MapLibre avec zoom molette direct, partage d'URL, export `.ics` et **liste d'attente** quand le trajet est complet.
3. **Réservation & Messagerie temps réel (`/trajets/[id]/contact` → `/messages`)** : demande structurée, carte interactive `BookingStatusCard`, synchronisation en direct WebSocket (**En direct**), édition/suppression de messages, modèles rapides et notifications navigateur/courriel.
4. **Publication & Conduite (`/publish` → `/my-offers` → `/my-offers/[id]/live` → `/my-offers/ledger`)** : brouillon auto, récurrence `Lun–Ven`, aller-retour, cockpit plein écran **Waze / Google Maps / 911**, et carnet d'impact 0 \$.
5. **Sécurité, PWA & Loi 25 (`/profile`, `/report`, `/install`, `/legal`)** : contrôles de vie privée, export JSON, suppression de compte, signalement contextualisé (911/811) et installation sur écran d'accueil avec QR code.
