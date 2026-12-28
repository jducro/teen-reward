<?php

return [
    'auth' => [
        'account_created' => 'Compte créé.',
        'logged_in' => 'Connecté.',
        'logged_out' => 'Déconnecté.',
        'registration_closed' => 'L\'inscription est fermée. Demandez à un parent de créer votre compte.',
    ],
    'passkeys' => [
        'confirmed' => 'Mot de passe confirmé.',
    ],
    'profile' => [
        'updated' => 'Profil mis à jour.',
        'password_updated' => 'Mot de passe mis à jour.',
        'account_deleted' => 'Compte supprimé.',
    ],
    'chore' => [
        'created' => 'Tâche créée.',
        'updated' => 'Tâche mise à jour.',
        'deleted' => 'Tâche supprimée.',
    ],
    'claim' => [
        'already_claimed_current_period' => 'Vous avez déjà réclamé cette tâche pour la période en cours.',
        'submitted_for_approval' => 'Demande envoyée pour validation.',
        'only_pending_can_be_approved' => 'Seules les demandes en attente peuvent être approuvées.',
        'approved' => 'Demande approuvée.',
        'points_given' => '[0,1] :count jeton donné à :teen.|[2,*] :count jetons donnés à :teen.',
        'only_pending_can_be_rejected' => 'Seules les demandes en attente peuvent être refusées.',
        'rejected' => 'Demande refusée.',
    ],
    'reward' => [
        'created' => 'Récompense créée.',
        'updated' => 'Récompense mise à jour.',
        'deleted' => 'Récompense supprimée.',
        'not_enough_points' => 'Vous n\'avez pas assez de jetons.',
        'redeemed' => 'Récompense échangée.',
        'redeemed_with_voucher' => 'Récompense échangée. Bon : :voucher',
        'voucher_failed' => 'Le bon Wi-Fi n\'a pas pu être généré. Tes jetons t\'ont été rendus, réessaie plus tard.',
        'redeemed_for_teen' => 'Récompense « :reward » échangée pour :teen.',
        'teen_not_enough_points' => 'Cet ado n\'a pas assez de jetons.',
        'only_physical_for_teen' => 'Seules les récompenses physiques peuvent être échangées pour un ado.',
        'limit_reached' => 'Limite atteinte pour cette récompense. Elle sera de nouveau disponible le :date.',
        'use_portal' => 'Connecte-toi au Wi-Fi invité et choisis ta récompense depuis le portail.',
    ],
    'redemption' => [
        'delivered' => 'Récompense remise.',
        'cancelled' => 'Échange annulé. :points jetons rendus à :teen.',
        'already_handled' => 'Cet échange a déjà été traité.',
    ],
    'teen' => [
        'created' => 'Compte ado créé.',
        'updated' => 'Compte ado mis à jour.',
        'points_updated' => 'Jetons ado mis à jour.',
        'deleted' => 'Compte ado supprimé.',
    ],
    'device' => [
        'approved' => 'Appareil approuvé.',
        'approved_wifi_access_failed' => 'Appareil approuvé, mais UniFi n’a pas pu rétablir son accès Wi-Fi actif.',
    ],
    'teen_ban' => [
        'active' => 'Cette action est indisponible pendant le bannissement.',
        'active_until' => 'Cette action est indisponible jusqu’au :ends_at.',
        'saved' => 'Bannissement enregistré.',
        'saved_wifi_failed' => 'Bannissement enregistré, mais UniFi n’a pas pu raccourcir l’accès Wi-Fi en cours. Réessayez.',
        'wifi_synced' => 'L’accès Wi-Fi suit maintenant le bannissement.',
        'wifi_failed' => 'UniFi n’a toujours pas pu modifier l’accès Wi-Fi. Réessayez plus tard.',
        'cancelled' => 'Bannissement planifié annulé.',
        'cannot_cancel' => 'Ce bannissement est déjà terminé ou levé.',
        'start_in_future' => 'Le début du bannissement doit se situer dans le futur.',
        'end_after_start' => 'La fin du bannissement doit être postérieure à son début.',
    ],
    'completion' => [
        'approved_points_added' => 'Tâche approuvée et jetons ajoutés.',
    ],
];
