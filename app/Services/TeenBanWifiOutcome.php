<?php

namespace App\Services;

enum TeenBanWifiOutcome
{
    case UpToDate;

    /** A device may keep its access during a ban. */
    case ShorteningFailed;

    /** A device did not get its time back yet: the portal gives it on the next visit. */
    case ExtensionFailed;
}
