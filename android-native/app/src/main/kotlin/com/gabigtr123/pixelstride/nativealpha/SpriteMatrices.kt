package com.gabigtr123.pixelstride.nativealpha

/**
 * Hand-crafted 8-bit NES/Famicom sprite matrices, UI icon matrices, and color palettes.
 *
 * Every matrix and palette is held as a stable singleton reference so [PixelSprites]'s
 * identity-keyed bitmap cache hits in O(1) with zero per-frame allocations.
 */
internal object SpriteMatrices {

    // -------------------------------------------------------------------------
    // Hero palettes & animation frames
    // -------------------------------------------------------------------------

    val STRIDE_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'H' to 0xFF304488.toInt(),
        'h' to 0xFF5878D0.toInt(),
        'V' to 0xFFFFE066.toInt(),
        'S' to 0xFFFFCC98.toInt(),
        'R' to 0xFFE83B48.toInt(),
        'r' to 0xFFA41E34.toInt(),
        'T' to 0xFFF4F2E8.toInt(),
        't' to 0xFFB8C2DC.toInt(),
        'B' to 0xFF283668.toInt(),
        'O' to 0xFFF09028.toInt(),
        'o' to 0xFF9E4C14.toInt(),
    )

    val LILY_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'H' to 0xFF7B3428.toInt(),
        'h' to 0xFFC86844.toInt(),
        'F' to 0xFFFFFDF5.toInt(),
        'L' to 0xFF48C868.toInt(),
        'S' to 0xFFFFD0A4.toInt(),
        'E' to 0xFF223868.toInt(),
        'R' to 0xFFE85898.toInt(),
        'r' to 0xFFA82864.toInt(),
        'T' to 0xFF38B87C.toInt(),
        't' to 0xFF207C58.toInt(),
        'B' to 0xFF2E2854.toInt(),
        'O' to 0xFFF4C848.toInt(),
        'o' to 0xFFB8781C.toInt(),
    )

    val KNIGHT_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'H' to 0xFF8CA0C4.toInt(),
        'h' to 0xFFDCE8FF.toInt(),
        'V' to 0xFF58E8FF.toInt(),
        'S' to 0xFF48587C.toInt(),
        'R' to 0xFF4888FF.toInt(),
        'r' to 0xFF2448A8.toInt(),
        'T' to 0xFFA8B8D8.toInt(),
        't' to 0xFF647498.toInt(),
        'B' to 0xFF384468.toInt(),
        'O' to 0xFFFFE05C.toInt(),
        'o' to 0xFFB88418.toInt(),
    )

    val NINJA_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF10101E.toInt(),
        'H' to 0xFF22243A.toInt(),
        'h' to 0xFF3E4268.toInt(),
        'V' to 0xFFFF4868.toInt(),
        'S' to 0xFFFFCC98.toInt(),
        'R' to 0xFFC858FF.toInt(),
        'r' to 0xFF7828B8.toInt(),
        'T' to 0xFF262842.toInt(),
        't' to 0xFF181A2E.toInt(),
        'B' to 0xFF181A2E.toInt(),
        'O' to 0xFFC858FF.toInt(),
        'o' to 0xFF6820A0.toInt(),
    )

    val ASTRO_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121526.toInt(),
        'H' to 0xFFDCE8FA.toInt(),
        'h' to 0xFFFFFFFF.toInt(),
        'V' to 0xFF48F0FF.toInt(),
        'S' to 0xFF284868.toInt(),
        'R' to 0xFFFF8828.toInt(),
        'r' to 0xFFB84814.toInt(),
        'T' to 0xFFEAF2FF.toInt(),
        't' to 0xFFA8BCD8.toInt(),
        'B' to 0xFF586C94.toInt(),
        'O' to 0xFFFFE05C.toInt(),
        'o' to 0xFFB88418.toInt(),
    )

    val VOLT_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF101424.toInt(),
        'H' to 0xFF184898.toInt(),
        'h' to 0xFF58E8FF.toInt(),
        'V' to 0xFFFFE848.toInt(),
        'S' to 0xFF285878.toInt(),
        'R' to 0xFF58F0FF.toInt(),
        'r' to 0xFF2088C8.toInt(),
        'T' to 0xFF223058.toInt(),
        't' to 0xFFFFD848.toInt(),
        'B' to 0xFF182240.toInt(),
        'O' to 0xFFFFE048.toInt(),
        'o' to 0xFF38A8D8.toInt(),
    )

    val GOLEM_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF14111C.toInt(),
        'H' to 0xFF6E7688.toInt(),
        'h' to 0xFFA4AEC0.toInt(),
        'V' to 0xFFFFB838.toInt(),
        'S' to 0xFF4C5466.toInt(),
        'R' to 0xFFE88828.toInt(),
        'r' to 0xFF984818.toInt(),
        'T' to 0xFF7A8294.toInt(),
        't' to 0xFFFFC848.toInt(),
        'B' to 0xFF50586A.toInt(),
        'O' to 0xFFD87828.toInt(),
        'o' to 0xFF783814.toInt(),
    )

    val GHOST_HERO_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF0A2C44.toInt(),
        'H' to 0xFF38C8E8.toInt(),
        'h' to 0xFFC0FFFF.toInt(),
        'V' to 0xFFFFFFFF.toInt(),
        'S' to 0xFF88F4FF.toInt(),
        'R' to 0xFF58F0FF.toInt(),
        'r' to 0xFF1E8CB8.toInt(),
        'T' to 0xFFA8FAFF.toInt(),
        't' to 0xFF48C8E4.toInt(),
        'B' to 0xFF1E7EA8.toInt(),
        'O' to 0xFF78F4FF.toInt(),
        'o' to 0xFF2898C4.toInt(),
        'F' to 0xFFE8FFFF.toInt(),
        'L' to 0xFF78F4FF.toInt(),
        'E' to 0xFF0A2C44.toInt(),
    )

    val RUNNER_RUN_0: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhhhHHK....",
        "...KhHHHHHHHK...",
        "...KHHKVVVVKK...",
        "...KSSKVVVVK....",
        "....KSSSSSK.....",
        "..KKKRRRRRKK....",
        ".KRrRRRRRRRK....",
        "Krr..KTTTTK.....",
        ".....KTTtTK.....",
        "....KTTTTTTK....",
        "....KTSKTtTK....",
        "....KK.KBBBK....",
        ".......KBBBK....",
        "......KBK.KBK...",
        ".....KBK...KBK..",
        "....KOK.....KOK.",
        "....KOoK....KOoK",
        "....KKKK....KKKK",
    )

    val RUNNER_RUN_1: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhhhHHK....",
        "...KhHHHHHHHK...",
        "...KHHKVVVVKK...",
        "...KSSKVVVVK....",
        "....KSSSSSK.....",
        ".KKKKRRRRRKK....",
        "KRrRRRRRRRRK....",
        ".K...KTTTTK.....",
        ".....KTTtTK.....",
        ".....KTTTTK.....",
        ".....KTtTSK.....",
        "......KBBBK.....",
        "......KBBBK.....",
        "......KBKBK.....",
        "......KBKBK.....",
        "......KOKOK.....",
        ".....KOoKOoK....",
        ".....KKKKKKK....",
    )

    val RUNNER_RUN_2: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhhhHHK....",
        "...KhHHHHHHHK...",
        "...KHHKVVVVKK...",
        "...KSSKVVVVK....",
        "....KSSSSSK.....",
        "..KKKRRRRRKK....",
        "KrrRRRRRRRRK....",
        ".KK..KTTTTK.....",
        ".....KTTtTK.....",
        "....KTTTTTTK....",
        "....KTtTKTSK....",
        ".....KBBBK.KK...",
        ".....KBBBK......",
        "....KBK.KBK.....",
        "....KBK..KBK....",
        "...KOK....KOK...",
        "...KOoK...KOoK..",
        "...KKKK...KKKK..",
    )

    val RUNNER_JUMP: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhhhHHK....",
        "...KhHHHHHHHK...",
        "...KHHKVVVVKK...",
        "...KSSKVVVVK....",
        "....KSSSSSK.....",
        "..KKKRRRRRKK....",
        ".KrrRRRRRRRK....",
        "Kr...KTTTTKKK...",
        ".....KTTtTTTK...",
        "....KTTTTKTSK...",
        "....KBBBK.KK....",
        "...KBKKBBK......",
        "..KOK..KBK......",
        "..KOoK..KOK.....",
        "..KKKK..KOoK....",
        "........KKKK....",
    )

    val RUNNER_DUCK: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhhhHHK....",
        "...KhHHHHHHHK...",
        "..KKHHKVVVVKK...",
        "KrrRRRRRRRRK....",
        ".KKKTTTTTTTK....",
        "...KTTtTTTSK....",
        "..KBBBBBBBK.....",
        ".KOKK..KOKK.....",
        ".KOoK..KOoK.....",
        ".KKKK..KKKK.....",
    )

    val LILY_RUN_0: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhHHFFK....",
        "...KhHHLLLHHK...",
        "..KHHHKSSSSEK...",
        ".KHHhKKSSSSSK...",
        "..KK..KSSSSK....",
        "..KKKRRRRRKK....",
        ".KRrRRRRRRRK....",
        "Krr..KTTTTK.....",
        ".....KTTtTK.....",
        "....KTTTTTTK....",
        "....KTSKTtTK....",
        "....KK.KBBBK....",
        ".......KBBBK....",
        "......KBK.KBK...",
        ".....KBK...KBK..",
        "....KOK.....KOK.",
        "....KOoK....KOoK",
        "....KKKK....KKKK",
    )

    val LILY_RUN_1: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhHHFFK....",
        "...KhHHLLLHHK...",
        "..KHHHKSSSSEK...",
        ".KHHhKKSSSSSK...",
        "..KK..KSSSSK....",
        ".KKKKRRRRRKK....",
        "KRrRRRRRRRRK....",
        ".K...KTTTTK.....",
        ".....KTTtTK.....",
        ".....KTTTTK.....",
        ".....KTtTSK.....",
        "......KBBBK.....",
        "......KBBBK.....",
        "......KBKBK.....",
        "......KBKBK.....",
        "......KOKOK.....",
        ".....KOoKOoK....",
        ".....KKKKKKK....",
    )

    val LILY_RUN_2: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhHHFFK....",
        "...KhHHLLLHHK...",
        "..KHHHKSSSSEK...",
        ".KHHhKKSSSSSK...",
        "..KK..KSSSSK....",
        "..KKKRRRRRKK....",
        "KrrRRRRRRRRK....",
        ".KK..KTTTTK.....",
        ".....KTTtTK.....",
        "....KTTTTTTK....",
        "....KTtTKTSK....",
        ".....KBBBK.KK...",
        ".....KBBBK......",
        "....KBK.KBK.....",
        "....KBK..KBK....",
        "...KOK....KOK...",
        "...KOoK...KOoK..",
        "...KKKK...KKKK..",
    )

    val LILY_JUMP: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhHHFFK....",
        "...KhHHLLLHHK...",
        ".KKHHHKSSSSEK...",
        "KHHhKKKSSSSSK...",
        ".KK...KSSSSK....",
        "..KKKRRRRRKK....",
        ".KrrRRRRRRRK....",
        "Kr...KTTTTKKK...",
        ".....KTTtTTTK...",
        "....KTTTTKTSK...",
        "....KBBBK.KK....",
        "...KBKKBBK......",
        "..KOK..KBK......",
        "..KOoK..KOK.....",
        "..KKKK..KOoK....",
        "........KKKK....",
    )

    val LILY_DUCK: List<String> = listOf(
        ".....KKKKKK.....",
        "....KhhHHFFK....",
        "..KKhHHLLLHHK...",
        ".KHHhHKSSSSEK...",
        "KrrRRRRRRRRK....",
        ".KKKTTTTTTTK....",
        "...KTTtTTTSK....",
        "..KBBBBBBBK.....",
        ".KOKK..KOKK.....",
        ".KOoK..KOoK.....",
        ".KKKK..KKKK.....",
    )

    // -------------------------------------------------------------------------
    // Hero cosmetic (cape & hat) colors
    // -------------------------------------------------------------------------

    const val COSMETIC_OUTLINE = 0xFF141224.toInt()
    const val COSMETIC_VISOR_OUTLINE = 0xFF121324.toInt()
    const val COSMETIC_WHITE = 0xFFFFFFFF.toInt()
    const val CAPE_HERO_FILL = 0xFFE83044.toInt()
    const val CAPE_HERO_HIGHLIGHT = 0xFFFF7888.toInt()
    const val CAPE_JETPACK_BODY = 0xFFB8C8E0.toInt()
    const val CAPE_JETPACK_STRIPE = 0xFFE84048.toInt()
    const val CAPE_JETPACK_FLAME_OUTER = 0xFFFF9820.toInt()
    const val CAPE_JETPACK_FLAME_CORE = 0xFFFFF8A8.toInt()
    const val CAPE_WINGS_FEATHER = 0xFFFFFDF5.toInt()
    const val CAPE_WINGS_GOLD = 0xFFFFE068.toInt()
    const val HAT_CROWN_GOLD = 0xFFFFE048.toInt()
    const val HAT_CROWN_GEM = 0xFFFF3858.toInt()
    const val HAT_WIZARD_CLOTH = 0xFF5844C8.toInt()
    const val HAT_WIZARD_BAND = 0xFFFFE05C.toInt()
    const val HAT_SANTA_RED = 0xFFE8283C.toInt()
    const val HAT_VISOR_GLOW = 0xFF48F0FF.toInt()
    const val HAT_HALO_GOLD = 0xFFFFE848.toInt()

    // -------------------------------------------------------------------------
    // Hazard palettes & sprites (classic & Christmas variants)
    // -------------------------------------------------------------------------

    val HOPPER_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141122.toInt(),
        'G' to 0xFF38B858.toInt(),
        'g' to 0xFF1E7440.toInt(),
        'L' to 0xFF9CF068.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
        'R' to 0xFFF04858.toInt(),
        'Y' to 0xFFFFE058.toInt(),
    )

    val HOPPER_IDLE: List<String> = listOf(
        "....KKKKKKKKKK....",
        "..KKLLLLGGGGGGKK..",
        ".KLLGGGGGGGGggggK.",
        ".KLGWWKGGWWKggggK.",
        "KGGGWKKGGWKKgggggK",
        "KGGGGGGGGGGggggggK",
        "KggggRRRRRRggggggK",
        ".KKKKKKKKKKKKKKKK.",
        "..KYYK......KYYK..",
        ".KYYKK......KKYYK.",
        ".KKKK........KKKK.",
    )

    val HOPPER_CROUCH: List<String> = listOf(
        "..................",
        "...KKKKKKKKKKKK...",
        ".KKYYYYYYYYYYYYKK.",
        "KYYGWWKGGWWKgggggK",
        "KGGGWKKGGWKKgggggK",
        "KggggRRRRRRggggggK",
        "KKKKKKKKKKKKKKKKKK",
        ".KYYK........KYYK.",
        ".KKKK........KKKK.",
    )

    val SWOOPER_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121024.toInt(),
        'P' to 0xFF7844B8.toInt(),
        'p' to 0xFF48247C.toInt(),
        'L' to 0xFFB47CF8.toInt(),
        'E' to 0xFFFFE048.toInt(),
        'R' to 0xFFFF4860.toInt(),
    )

    val SWOOPER_UP: List<String> = listOf(
        "KKK..............KKK",
        "KLLKK..........KKLLK",
        ".KPPPKK.KKKK.KKPPPK.",
        "..KppppKPPPPKppppK..",
        "...KKKKPPLLPKKKKK...",
        "......KPEKPEK.......",
        "......KPPPPPK.......",
        ".......KPRPK........",
        "........KKK.........",
    )

    val SWOOPER_DOWN: List<String> = listOf(
        "........KKKK........",
        ".......KPPPPK.......",
        "......KPPLLPK.......",
        "...KKKKPEKPEKKKK....",
        "..KPPPKPPPPPKPPPK...",
        ".KLLppKKPRPKKppLLK..",
        "KppKK...KKK...KKppK.",
        "KKK.............KKK.",
    )

    val SPIKE_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141628.toInt(),
        'M' to 0xFFD8E2F4.toInt(),
        'm' to 0xFF8A98B8.toInt(),
        'd' to 0xFF4A5470.toInt(),
        'R' to 0xFFE84454.toInt(),
    )

    val SPIKE_SPRITE: List<String> = listOf(
        "......KK......",
        ".....KMMK.....",
        ".....KMmK.....",
        "....KMMmmK....",
        "....KMMmmK....",
        "...KMMmmdmK...",
        "..KKMMmmdmKK..",
        ".KMMKMMmmdMMK.",
        ".KMmKMMmmdMmK.",
        "KMMmKRRRRRmmdK",
        "KMMmKdddddmmdK",
        "KmmmdKdddKdddK",
        "KddddddddddddK",
        "KKKKKKKKKKKKKK",
    )

    val XMAS_SPIKE_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'R' to 0xFFE83044.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
        'C' to 0xFF88E0FF.toInt(),
        'c' to 0xFF48A8E0.toInt(),
    )

    val XMAS_SPIKE_SPRITE: List<String> = listOf(
        "..KKK....KKK..",
        ".KWRWK..KCCCK.",
        ".KRWKK..KCcCK.",
        "..KRK....KCK..",
        "..KWK...KCCCK.",
        "..KRK..KCWWcK.",
        "..KWK..KCRRCK.",
        ".KRRRK.KCWWcK.",
        ".KWWWK.KCRRCK.",
        "KRRRRRKKWWWWKK",
        "KWWWWWWWWWWWWK",
        "KKKKKKKKKKKKKK",
    )

    val XMAS_HOPPER_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'R' to 0xFFE83044.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
        'B' to 0xFFC87838.toInt(),
        'b' to 0xFF8C4C1C.toInt(),
        'G' to 0xFF48D870.toInt(),
    )

    val XMAS_HOPPER_IDLE: List<String> = listOf(
        ".....KKKK.....",
        "....KRRRRK....",
        "...KWWWWWWK...",
        "..KBBBBBBBBK..",
        ".KBBWBBBBWBBK.",
        ".KBBKBBBBKBBK.",
        ".KBBWWWWWWBBK.",
        "..KBBBGGGBBK..",
        "..KBBBRRRBBK..",
        "..KbbBBBBbbK..",
        "...KK....KK...",
        "..............",
    )

    val XMAS_HOPPER_CROUCH: List<String> = listOf(
        "..............",
        "....KKKKKK....",
        "...KRRRRRRK...",
        "..KWWWWWWWWK..",
        ".KBBBBBBBBBBK.",
        "KBBWBBBBBBWBBK",
        "KBBKBBBBBBKBBK",
        "KBBBWWWWWWBBBK",
        ".KBBBGGGGBBBK.",
        ".KbbBRRRRbbBK.",
        "..KKK....KKK..",
        "..............",
    )

    val XMAS_SWOOPER_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'G' to 0xFFFFE05C.toInt(),
        'R' to 0xFFE83044.toInt(),
        'r' to 0xFFA4182C.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
        'C' to 0xFF78E8FF.toInt(),
    )

    val XMAS_SWOOPER_UP: List<String> = listOf(
        "KKK....KKKK....KKK",
        "KCCKK..KGGK..KKCCK",
        ".KCCCKKRRRRKKCCCK.",
        "..KCKKRWWWRRKCKK..",
        "....KRRGGGGRRK....",
        "....KRRRRRRRRK....",
        "....KrrRRRRrrK....",
        ".....KKrrrrKK.....",
        ".......KKKK.......",
    )

    val XMAS_SWOOPER_DOWN: List<String> = listOf(
        ".......KKKK.......",
        "......KKGGKK......",
        "....KKRRRRRRKK....",
        "..KKKRRWWWRRRKKK..",
        ".KCCKRRGGGGRRKCCK.",
        "KCCCKRRRRRRRRKCCCK",
        "KKK.KrrRRRRrrK.KKK",
        ".....KKrrrrKK.....",
        ".......KKKK.......",
    )

    // -------------------------------------------------------------------------
    // Collectible palettes & sprites
    // -------------------------------------------------------------------------

    val COIN_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF261810.toInt(),
        'Y' to 0xFFFFD838.toInt(),
        'L' to 0xFFFFF8B8.toInt(),
        'O' to 0xFFD88018.toInt(),
    )

    val COIN_FRAME_MID: List<String> = listOf(
        "...KKKK...",
        "..KLYYYK..",
        "..KLYOYK..",
        "..KLYOYK..",
        "..KLYOYK..",
        "..KLYOYK..",
        "..KYYOOK..",
        "...KKKK...",
    )

    val COIN_FRAMES: List<List<String>> = listOf(
        listOf(
            "..KKKKKK..",
            ".KLLYYYYK.",
            "KLYYOOYYOK",
            "KLYOYLYYOK",
            "KLYOYLYYOK",
            "KLYYOOYYOK",
            ".KYYOOOOYK",
            "..KKKKKK..",
        ),
        COIN_FRAME_MID,
        listOf(
            "....KK....",
            "...KLYK...",
            "...KLYK...",
            "...KLYK...",
            "...KLYK...",
            "...KLYK...",
            "...KOYK...",
            "....KK....",
        ),
        COIN_FRAME_MID,
    )

    val GIFT_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141224.toInt(),
        'R' to 0xFFE83044.toInt(),
        'r' to 0xFFA4182C.toInt(),
        'G' to 0xFFFFE05C.toInt(),
        'g' to 0xFFD09418.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
    )

    val GIFT_SPRITE: List<String> = listOf(
        "..KKK..KKK..",
        ".KGGKKKKGGK.",
        "..KGWGGWGK..",
        ".KKKKKKKKKK.",
        "KRRRRGGRRRRK",
        "KRWWRGGRRRRK",
        "KGGGGGGGGGGK",
        "KggggGGggggK",
        "KRRRRGGRRRRK",
        "KrrrrGGRrrrK",
        "KrrrrggrrrrK",
        ".KKKKKKKKKK.",
    )

    val SHIELD_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF101830.toInt(),
        'C' to 0xFF58D8FF.toInt(),
        'L' to 0xFFE4FCFF.toInt(),
        'B' to 0xFF2878D8.toInt(),
    )

    val SHIELD_SPRITE: List<String> = listOf(
        "..KKKKKKKK..",
        ".KLLLLCCCCK.",
        "KLCCLLLLCCBK",
        "KLCLLCCLLCBK",
        "KLCLLLLCCCBK",
        ".KCCBBBBCCK.",
        "..KCCBBCCK..",
        "...KCCCCK...",
        "....KKKK....",
    )

    val HEART_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF24101C.toInt(),
        'R' to 0xFFF03854.toInt(),
        'L' to 0xFFFFA4B4.toInt(),
        'D' to 0xFF9E1834.toInt(),
    )

    val HEART_SPRITE: List<String> = listOf(
        ".KKK..KKK.",
        "KLLRKRRRDK",
        "KLRRRRRRDK",
        "KRRRRRRRDK",
        ".KRRRRRDK.",
        "..KRRRDK..",
        "...KRDK...",
        "....KK....",
    )

    val MAGNET_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF181024.toInt(),
        'R' to 0xFFF04068.toInt(),
        'M' to 0xFFE8EEF8.toInt(),
        'S' to 0xFF98A8C8.toInt(),
    )

    val MAGNET_SPRITE: List<String> = listOf(
        ".KKK..KKK.",
        "KMMK..KMMK",
        "KSSK..KSSK",
        "KRRK..KRRK",
        "KRRK..KRRK",
        "KRRKKKKRRK",
        ".KRRRRRRK.",
        "..KKKKKK..",
    )

    val DOUBLE_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF241808.toInt(),
        'Y' to 0xFFFFE048.toInt(),
        'L' to 0xFFFFFDF0.toInt(),
        'O' to 0xFFF08820.toInt(),
    )

    val DOUBLE_SPRITE: List<String> = listOf(
        "....KK....",
        "...KLYK...",
        ".KKLYYYKK.",
        "KLLYYYYYOK",
        ".KYYYYOOK.",
        "..KYYOOK..",
        ".KYYKKYOK.",
        ".KK....KK.",
    )

    val SLOWMO_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF10182C.toInt(),
        'G' to 0xFFFFE068.toInt(),
        'C' to 0xFF78F0FF.toInt(),
        'B' to 0xFF3888E8.toInt(),
    )

    val SLOWMO_SPRITE: List<String> = listOf(
        ".KKKKKKKK.",
        ".KGGGGGGK.",
        "..KCCCCK..",
        "...KCCK...",
        "...KBBK...",
        "..KBBBBK..",
        ".KGGGGGGK.",
        ".KKKKKKKK.",
    )

    val TURBO_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141224.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
        'Y' to 0xFFFFE848.toInt(),
        'O' to 0xFFFF9820.toInt(),
    )

    val TURBO_SPRITE: List<String> = listOf(
        "....KKKK..",
        "...KWWYK..",
        "..KWWYYK..",
        ".KWWYYKK..",
        "KWWYYYYYK.",
        "KKKYYYOK..",
        "..KYYOK...",
        ".KYYOK....",
        ".KOOOK....",
        "..KKK.....",
    )

    val STAR_COIN_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF261608.toInt(),
        'Y' to 0xFFFFDC38.toInt(),
        'L' to 0xFFFFFCE0.toInt(),
        'O' to 0xFFE88C18.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
    )

    val STAR_COIN_SPRITE: List<String> = listOf(
        "...KKKKKK...",
        "..KLLYYYYK..",
        ".KLYYWWYYOK.",
        "KLYYYWWYYYOK",
        "KLYWWLLWWYOK",
        "KLYYLLLLYYOK",
        "KLYYYLLYYYOK",
        "KLYYLYYLYYOK",
        ".KYYOYYOOYK.",
        "..KOOOOOOK..",
        "...KKKKKK...",
    )

    // -------------------------------------------------------------------------
    // Boss palettes & sprites
    // -------------------------------------------------------------------------

    val BOSS_BEETLE_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'M' to 0xFF586888.toInt(),
        'L' to 0xFF98B0D8.toInt(),
        'R' to 0xFFFF4858.toInt(),
        'Y' to 0xFFFFE048.toInt(),
    )

    val BOSS_BEETLE_SPRITE: List<String> = listOf(
        ".....KKKKKKKK.....",
        "...KKLLLLLLMMKK...",
        "..KLLLYYLLLLMMMK..",
        ".KLLMYYYYLLMMMMMK.",
        "KLLMMMMMMMMMMMMMMK",
        "KMRRMMLLMMLLMMMMMK",
        "KMRRMMMMMMMMMMMMMK",
        "KMMMMMMMMMMMMMMMMK",
        ".KKKKKKKKKKKKKKKK.",
        "..KMMK..KMMK..KMK.",
        ".KMMK..KMMK..KMMK.",
    )

    val BOSS_GOLEM_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141224.toInt(),
        'S' to 0xFFC87838.toInt(),
        'L' to 0xFFF4B868.toInt(),
        'D' to 0xFF783C1C.toInt(),
        'G' to 0xFFFFE848.toInt(),
    )

    val BOSS_GOLEM_SPRITE: List<String> = listOf(
        "....KKKKKKKKKK....",
        "...KLLLLLLLLSSK...",
        "..KLSSSSSSSSSSDK..",
        ".KLSSGGSSSSGGSSDK.",
        ".KSSSSSSSSSSSSSDK.",
        "KKLSSDDDDDDDDSSDK.",
        "KLSLLSSGGGGSSLLSDK",
        "KLSSSSSGGGGSSSSSDK",
        "KDDSSSSSSSSSSSSDDK",
        ".KKDDSSSDDDSSSDKK.",
        "..KDDDK....KDDDK..",
        "..KKKKK....KKKKK..",
    )

    val BOSS_DRONE_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF101428.toInt(),
        'B' to 0xFF384C78.toInt(),
        'L' to 0xFF88A8E0.toInt(),
        'C' to 0xFF48F4FF.toInt(),
        'R' to 0xFFFF4878.toInt(),
    )

    val BOSS_DRONE_SPRITE: List<String> = listOf(
        "......KKKKKK......",
        "...KKKLLLLLLKKK...",
        "..KLLBBBBBBBBLLK..",
        ".KLBBCCCCCCCCBBLK.",
        "KLBBCCCRRRRCCCBBKK",
        "KBBBCCCRRRRCCCBBBK",
        "KLBBCCCCCCCCBBLKK.",
        "..KLLBBBBBBBBLLK..",
        "...KKKBBBBBBKKK...",
        "....KC......CK....",
        "....KK......KK....",
    )

    val BOSS_WYRM_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121028.toInt(),
        'P' to 0xFF9848E8.toInt(),
        'L' to 0xFFE898FF.toInt(),
        'C' to 0xFF58F0FF.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
    )

    val BOSS_WYRM_SPRITE: List<String> = listOf(
        "..KK..........KK..",
        ".KCCK..KKKK..KCCK.",
        "KCCPKKPLLLLPKKPCCK",
        "KCPPPPPLLLPPPPPPPK",
        ".KPPWWPPPPWWPPPPK.",
        "..KPPPPCCPPPPPPK..",
        "...KPPCCCCPPPPK...",
        "..KLLPPPPPPPPLLK..",
        ".KCCK..KKKK..KCCK.",
        "..KK..........KK..",
    )

    val BOSS_KRAMPUS_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF101224.toInt(),
        'I' to 0xFF4898E8.toInt(),
        'i' to 0xFF245898.toInt(),
        'C' to 0xFFA8F0FF.toInt(),
        'R' to 0xFFE83044.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
        'G' to 0xFFFFE05C.toInt(),
    )

    val BOSS_KRAMPUS_SPRITE: List<String> = listOf(
        ".KK............KK.",
        "KGGK..KKKKKK..KGGK",
        ".KGGKKRRRRRRKKGGK.",
        "..KWWWRRRRRRWWWK..",
        "..KCCIIIIIIIIICK..",
        ".KCIIKKIIIKKIICK..",
        ".KCIIGGIIIGGIICK..",
        ".KCCIIIIIIIIICCK..",
        "KRRWWIIIIIIIIWWRRK",
        "KRIIWWRRRRRRWWIIKK",
        "KIIiiRRRRRRRRiiIIK",
        ".KIIiWWGGGGWWiIIK.",
        "..KiiiiRRRRiiiiK..",
        "..KKKiiKKKKiiKKK..",
    )

    val BOSS_KRAKEN_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF0A1424.toInt(),
        'T' to 0xFF1C6888.toInt(),
        't' to 0xFF10425C.toInt(),
        'L' to 0xFF3CA8B8.toInt(),
        'C' to 0xFF58F8E8.toInt(),
        'Y' to 0xFFFFE858.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
    )

    val BOSS_KRAKEN_SPRITE: List<String> = listOf(
        ".....KKKKKKKK.....",
        "...KKLLTTTTTTKK...",
        "..KLLTTTTTTTTttK..",
        ".KLTTCCCTTTCCtttK.",
        ".KLTTTTTTTTTTtttK.",
        ".KTTYYWKTTKYYWttK.",
        ".KTTYYKKTTKYYKttK.",
        "..KTTTTCCCCttttK..",
        "..KKTTTTTTTTttKK..",
        ".KTTKTTKTTKTTKttK.",
        "KTTK.KTK..KTK.KttK",
        "KCK..KTK..KTK..KCK",
        ".KK..KCK..KCK..KK.",
    )

    val BOSS_AUTOMATON_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF14101C.toInt(),
        'B' to 0xFFC89438.toInt(),
        'b' to 0xFF7C4E1C.toInt(),
        'L' to 0xFFFFE878.toInt(),
        'G' to 0xFF58F0FF.toInt(),
        'R' to 0xFFFF5838.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
    )

    val BOSS_AUTOMATON_SPRITE: List<String> = listOf(
        "..KK..KK..KK..KK..",
        "..KLLKLLKKLLKLLK..",
        "..KBBBBBBBBBBBBK..",
        ".KLBBBBBBBBBBBBbK.",
        ".KBBBGGGBBGGGBBbK.",
        ".KBBBGWGBBGWGBBbK.",
        "KKLBBBBBBBBBBBBbKK",
        "KLBBbBBRRRRBBbBBbK",
        "KBBBbBBRLLRBBbBBbK",
        ".KbbbbBBBBBBbbbbK.",
        "..KbbbKBBBBKbbbK..",
        "..KbbK.KKKK.KbbK..",
        "..KKKK......KKKK..",
    )

    val BOSS_OMEGA_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF0A0618.toInt(),
        'V' to 0xFF2C1854.toInt(),
        'P' to 0xFF7834C8.toInt(),
        'M' to 0xFFFF58D8.toInt(),
        'G' to 0xFFFFE868.toInt(),
        'C' to 0xFF78F4FF.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
    )

    val BOSS_OMEGA_SPRITE: List<String> = listOf(
        "KK......KKKK......KK",
        "KMK...KKGGGGKK...KMK",
        "KMMK.KGGVVVVGGK.KMMK",
        ".KPMKGGVVPPVVGGKMPK.",
        ".KPPKGVVPMMPVVGKPPK.",
        "..KKKGVPWWWWPVGKKK..",
        "KCCKKGVPWGGWPVGKKCCK",
        "KMMKKGVPWWWWPVGKKMMK",
        "..KKKGVVPMMPVVGKKK..",
        ".KPPKGGVVPPVVGGKPPK.",
        ".KPMK.KGGVVGGK.KMPK.",
        "KMMK...KKGGKK...KMMK",
        "KMK......KK......KMK",
        "KK................KK",
    )

    // -------------------------------------------------------------------------
    // Pet palettes & sprites
    // -------------------------------------------------------------------------

    val PET_FOX_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141224.toInt(),
        'O' to 0xFFF07824.toInt(),
        'L' to 0xFFFFB858.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
    )

    val PET_FOX_SPRITE: List<String> = listOf(
        ".KK....KK.",
        "KOWK..KOWK",
        "KOOOKKOOOK",
        "KOLLLLLLOK",
        "KOWKLLKWOK",
        ".KOOOOOOK.",
        "KKOOWWOOK.",
        "KWWK..K.K.",
        ".KK.......",
    )

    val PET_OWL_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141224.toInt(),
        'C' to 0xFFA8DCFF.toInt(),
        'W' to 0xFFF4FAFF.toInt(),
        'Y' to 0xFFFFE048.toInt(),
        'B' to 0xFF4878B8.toInt(),
    )

    val PET_OWL_SPRITE: List<String> = listOf(
        "..KK..KK..",
        ".KCCKKCCK.",
        "KCCWWWWCCK",
        "KCWYKKYWCK",
        "KCWWYYWWCK",
        "KBCWWWWCBK",
        ".KBWWWWBK.",
        "..KYYYYK..",
        "...KKKK...",
    )

    val PET_DRAGON_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF141224.toInt(),
        'R' to 0xFFE83848.toInt(),
        'O' to 0xFFFF9828.toInt(),
        'Y' to 0xFFFFE858.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
    )

    val PET_DRAGON_SPRITE: List<String> = listOf(
        ".KK....KK.",
        "KYYK..KRRK",
        ".KRRKKRRWK",
        "KRRRRRRKRY",
        "KROORRRRRK",
        ".KROOORRK.",
        "..KRRRRK..",
        "..K.KK.K..",
        "..........",
    )

    val PET_REINDEER_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'A' to 0xFFF4DCA8.toInt(),
        'B' to 0xFF9E5830.toInt(),
        'b' to 0xFF6A3618.toInt(),
        'W' to 0xFFFFFDF5.toInt(),
        'R' to 0xFFFF2838.toInt(),
        'G' to 0xFF48C868.toInt(),
    )

    val PET_REINDEER_SPRITE: List<String> = listOf(
        ".K.K....K.K.",
        ".KAK....KAK.",
        "..KAKKKKAK..",
        "..KBBBBBBK..",
        ".KBBWBBWBBK.",
        ".KBBKBBKBBKR",
        ".KBBBBBBBBRR",
        "..KGGGGGGK..",
        ".KBBBBBBBBK.",
        ".KbbBBBBbbK.",
        "..KK....KK..",
        "............",
    )

    val PET_CYBER_CAT_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF101424.toInt(),
        'T' to 0xFF2A3A58.toInt(),
        'L' to 0xFF4888A8.toInt(),
        'C' to 0xFF68F0D8.toInt(),
        'W' to 0xFFFFFFFF.toInt(),
        'P' to 0xFFFF58B8.toInt(),
    )

    val PET_CYBER_CAT_SPRITE: List<String> = listOf(
        ".KK....KK.",
        "KCKK..KKCK",
        "KTLKKKKLTK",
        "KTLTTTTLTK",
        "KTCCWWCCTK",
        ".KTTTTTTK.",
        "KKTPPPTKK.",
        "KC.KTTK.K.",
        "....KK....",
    )

    val PET_PHOENIX_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF181020.toInt(),
        'R' to 0xFFE83828.toInt(),
        'O' to 0xFFFF8828.toInt(),
        'Y' to 0xFFFFE048.toInt(),
        'W' to 0xFFFFF8D8.toInt(),
    )

    val PET_PHOENIX_SPRITE: List<String> = listOf(
        "...KYYK...",
        "KK.KOYK.KK",
        "KRKKOOKKRK",
        "KROOYWOKRK",
        ".KROYYOOK.",
        "..KROOOK..",
        ".KRYKOYRK.",
        "KRR..KK.RK",
        "..........",
    )

    // -------------------------------------------------------------------------
    // UI icon palette & matrices
    // -------------------------------------------------------------------------

    val UI_ICON_PALETTE: Map<Char, Int> = mapOf(
        'K' to 0xFF121324.toInt(),
        'D' to 0xFF1A1628.toInt(),
        'W' to 0xFFF8F6EE.toInt(),
        'Y' to 0xFFFFE05C.toInt(),
        'y' to 0xFFFFF8B8.toInt(),
        'O' to 0xFFF09028.toInt(),
        'o' to 0xFFB86414.toInt(),
        'R' to 0xFFFF5870.toInt(),
        'r' to 0xFFC42438.toInt(),
        'G' to 0xFF78F0A8.toInt(),
        'g' to 0xFF2CA864.toInt(),
        'C' to 0xFF78E8FF.toInt(),
        'c' to 0xFF3898D8.toInt(),
        'S' to 0xFFA2B2DC.toInt(),
        's' to 0xFF586898.toInt(),
        'E' to 0xFF272D4F.toInt(),
        'e' to 0xFF3E4878.toInt(),
    )

    val ICON_TROPHY: List<String> = listOf(
        ".KKKKKKKK.",
        "KYyYYYYYOK",
        "KYYYYYYYOK",
        "KKYYYYYYKK",
        ".KYYYYYOK.",
        "..KYYYYK..",
        "...KYYK...",
        "..KYYYYK..",
        ".KOOOOOOK.",
        ".KKKKKKKK.",
    )

    val ICON_COIN: List<String> = listOf(
        "..KKKKKK..",
        ".KYYYYYYK.",
        "KYyYYYYYOK",
        "KYyYOOYYOK",
        "KYYYOOYYOK",
        "KYYYOOYYOK",
        "KYYYYYYOOK",
        "KYYYYOOOOK",
        ".KOOOOOOK.",
        "..KKKKKK..",
    )

    val ICON_STREAK: List<String> = listOf(
        "....KK....",
        "...KORK...",
        "..KOYYRK..",
        ".KOOYYORK.",
        "KOOYyYYORK",
        "KOYyWWYORK",
        "KOYYWWYORK",
        ".KOOYYORK.",
        "..KOOOOK..",
        "...KKKK...",
    )

    val ICON_SUN: List<String> = listOf(
        "....YY....",
        ".Y.KKKK.Y.",
        "..KYYYYK..",
        ".KYyYYYOK.",
        "YKYYYYYYKY",
        "YKYYYYYOKY",
        ".KYYYYOOK.",
        "..KOOOOK..",
        ".Y.KKKK.Y.",
        "....YY....",
    )

    val ICON_MOON: List<String> = listOf(
        "...KKKK..y",
        "..KYYYYK..",
        ".KYyYYK...",
        "KYYYYK....",
        "KYYYYK..Y.",
        "KYYYYK....",
        ".KYYYYK...",
        "..KYYYYKK.",
        "...KYYYYK.",
        "....KKKK..",
    )

    val ICON_RAIN: List<String> = listOf(
        "..KKKKK...",
        ".KWWWWWK..",
        "KWWWWWWSK.",
        "KSSSSSSSK.",
        ".KKKKKKKK.",
        "..C..C..C.",
        ".C..C..C..",
        "...C..C...",
        "..C..C....",
        "..........",
    )

    val ICON_STORM: List<String> = listOf(
        "..KKKKK...",
        ".KSSSSSK..",
        "KSSSSssSK.",
        ".KKKKKKKK.",
        "....YYK...",
        "...YYK....",
        "..YYYYK...",
        "....YYK...",
        "...YK.....",
        "..........",
    )

    val ICON_SNOW: List<String> = listOf(
        "....WC....",
        ".C..WC..C.",
        "..C.WC.C..",
        "...CWWC...",
        "WWWWWWWWWW",
        "...CWWC...",
        "..C.WC.C..",
        ".C..WC..C.",
        "....WC....",
        "..........",
    )

    val ICON_FOG: List<String> = listOf(
        "..........",
        ".CCCCCCCC.",
        "WWWWWWWW..",
        "..........",
        "..WWWWWWWW",
        ".SSSSSSSS.",
        "..........",
        "CCCCCCCC..",
        "..SSSSSSSS",
        "..........",
    )

    val ICON_TREE: List<String> = listOf(
        "....YY....",
        "...KGGK...",
        "..KGRgGK..",
        "..KgggGK..",
        ".KGGYGGGK.",
        ".KggRgggK.",
        "KGGGGGGGGK",
        "KgRggYggRK",
        "...KooK...",
        "...KKKK...",
    )

    val ICON_SOUND_ON: List<String> = listOf(
        ".....KK....",
        "....KWWK.Y.",
        "...KWWWK..Y",
        "KKKKWWWKY.Y",
        "KWWWWWWK..Y",
        "KWWWWWWKY.Y",
        "KKKKWWWK..Y",
        "...KWWWK.Y.",
        "....KWWK...",
        ".....KK....",
    )

    val ICON_SOUND_OFF: List<String> = listOf(
        ".....KK....",
        "....KWWK...",
        "...KWWWK...",
        "KKKKWWWKRR.",
        "KWWWWWWK.RR",
        "KWWWWWWK.RR",
        "KKKKWWWKRR.",
        "...KWWWK...",
        "....KWWK...",
        ".....KK....",
    )

    val ICON_PAUSE: List<String> = listOf(
        ".KKKK.KKKK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KWWK.KWWK",
        ".KKKK.KKKK",
    )

    val ICON_PLAY_DARK: List<String> = listOf(
        ".KK......",
        ".KKKK....",
        ".KDWDKK..",
        ".KDDWWDK.",
        ".KDDDWWDK",
        ".KDDDWWDK",
        ".KDDWWDK.",
        ".KDWDKK..",
        ".KKKK....",
        ".KK......",
    )

    val ICON_RESTART: List<String> = listOf(
        "..KKKKKK..",
        ".KWWWWWWKK",
        "KWWKKKKWWK",
        "KWWK..WWWW",
        "KWWK...WW.",
        "KWWK......",
        "KWWK..KWWK",
        "KWWKKKKWWK",
        ".KWWWWWWK.",
        "..KKKKKK..",
    )

    val ICON_HOME: List<String> = listOf(
        "....KK....",
        "...KRRK...",
        "..KRRRRK..",
        ".KRRRRRRK.",
        "KRRRRRRRRK",
        ".KWWWWWWK.",
        ".KWKKKKWK.",
        ".KWKOOOWK.",
        ".KWKOOOWK.",
        ".KKKKKKKK.",
    )

    val ICON_CHECK: List<String> = listOf(
        ".......KK",
        "......KGK",
        ".....KGGK",
        ".KK.KGGK.",
        "KGGKKGGK.",
        "KGGGGGK..",
        ".KGGGGK..",
        "..KGGK...",
        "...KK....",
    )

    val ICON_HEART_EMPTY: List<String> = listOf(
        ".KKK..KKK.",
        "KEeEKKeeEK",
        "KeEEEEEEeK",
        "KEEEEEEEEK",
        ".KEEEEEEK.",
        "..KEEEEK..",
        "...KEEK...",
        "....KK....",
    )

    val ICON_BOLT: List<String> = listOf(
        "....KKKK..",
        "...KCCYK..",
        "..KCCYYK..",
        ".KCCYYKK..",
        "KCCYYYYYK.",
        "KKKYYYYCK.",
        "..KYYCCK..",
        ".KYYCCK...",
        ".KCCCK....",
        "..KKK.....",
    )

    val ICON_RELIC: List<String> = listOf(
        "....KK....",
        "...KCCK...",
        "..KCWWCK..",
        ".KCWYYWCK.",
        "KCWYyyYWCK",
        "KCCYYYYCCK",
        ".KCCYYCCK.",
        "..KCCCCK..",
        "...KccK...",
        "....KK....",
    )

    val ICON_CHALLENGE: List<String> = listOf(
        "..KKKKKK..",
        ".KRRRRRRK.",
        "KRWWWWWWRK",
        "KRWRRRRWRK",
        "KRWRYYRWRK",
        "KRWRYYRWRK",
        "KRWRRRRWRK",
        "KRWWWWWWRK",
        ".KRRRRRRK.",
        "..KKKKKK..",
    )

    val ICON_LOCK: List<String> = listOf(
        "...KKKK...",
        "..KSSSSK..",
        "..KSKKSK..",
        "..KSKKSK..",
        ".KKKKKKKK.",
        ".KYYYYYYK.",
        ".KYYKKYYK.",
        ".KYYKKYYK.",
        ".KOOOOOOK.",
        ".KKKKKKKK.",
    )

    val ICON_STAR: List<String> = listOf(
        "....KK....",
        "...KyyK...",
        "...KYYK...",
        "KKKYYYYKKK",
        "KyyYYYYYOK",
        ".KYYYYYOK.",
        "..KYYYOK..",
        ".KYYKKYOK.",
        ".KYK..KOK.",
        "..K....K..",
    )

    val ICON_MAP: List<String> = listOf(
        ".KKKKKKKK.",
        "KGGcCCcGGK",
        "KGGcYYcGGK",
        "KGgcYYcgGK",
        "KcccYYcccK",
        "KGGcYYcGGK",
        "KGGcRRcGGK",
        "KGgcRRcgGK",
        "KcccCCcccK",
        ".KKKKKKKK.",
    )

    val ICON_CROWN: List<String> = listOf(
        "....KK....",
        ".KKKyyKKK.",
        "KyyKYYKyyK",
        "KYYKYYKYYK",
        "KYYYYYYYYK",
        "KYYRYYRYYK",
        "KYYYYYYYOK",
        ".KOOOOOOK.",
        ".KKKKKKKK.",
        "..........",
    )
}
