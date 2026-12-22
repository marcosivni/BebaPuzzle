#!/usr/bin/env python3
"""
Gerador das 12 ilustrações coloridas 1:1 para o Quebra-Cabeça Turma da Beba
(6 cenas da História 1 + 6 cenas da História 2), seguindo 100% a Bíblia Canônica.

Lê automaticamente GEMINI_API_KEY* de ../TurmaDaBeba/.env (ou variáveis de ambiente)
e usa as referências de pose única em ../TurmaDaBeba/assets/refs/.
"""

import argparse
import base64
import concurrent.futures
import os
import re
import sys
import time
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image

try:
    from google import genai
except ImportError:
    genai = None

try:
    import fal_client
except ImportError:
    fal_client = None

ROOT = Path(__file__).resolve().parent.parent
TURMA_ROOT = ROOT.parent / "TurmaDaBeba"
REFS_DIR = TURMA_ROOT / "assets" / "refs"
RAW_DIR = ROOT / "raw_renders"
WEB_DIR = ROOT / "assets" / "puzzles"

MODEL_NAME = "gemini-nano-banana-2.1"

STYLE_SUFFIX = (
    " CRITICAL ANATOMY & CONTINUITY: Every character with hands has EXACTLY 4 cartoon fingers per hand "
    "(1 thumb + 3 fingers, NEVER 5 fingers). ZERO human characters anywhere. ZERO duplicate characters. "
    "All feet/hooves/wheels firmly grounded or naturally mid-action without stepping awkwardly onto background props. "
    "A Laranjita é a caixa de suco de laranja, a Beba é a caixa de leite branca com tutu rosa e luvas brancas, "
    "e o Choco é a caixa de achocolatado de moletom azul-marinho. "
    "PUZZLE-FRIENDLY COMPOSITION: Rich, joyful, edge-to-edge 1:1 square storybook illustration with colorful, "
    "distinct visual details across all four quadrants (sky, plants, props, characters, warm textures) so every "
    "jigsaw puzzle piece is fun and recognizable to assemble, avoiding huge blank empty areas. "
    "ART STYLE: Contemporary 2D illustrated children's storybook art matching the reference sheets, warm watercolor "
    "washes with gentle colored-pencil texture, crisp uniform dark-charcoal #231F20 ink outlines on every character "
    "and animal, golden hour warmth. ZERO text, ZERO letters, ZERO numbers, ZERO speech bubbles, ZERO logos."
)

SCENES = [
    # ===================== HISTÓRIA 1: A VIAGEM DA FAZENDA ATÉ A CAIXINHA =====================
    {
        "id": "ep01_01_playground",
        "story": 1,
        "title": "Pique-Lanche no Playground",
        "refs": ["ref_beba.jpg", "ref_choco.jpg", "ref_laranjita.jpg", "ref_gominha.jpg"],
        "prompt": (
            "Using the exact character designs from the attached reference images (Beba from ref_beba, "
            "Choco from ref_choco, Laranjita from ref_laranjita, Gominha from ref_gominha), create a vibrant "
            "1:1 square children's storybook illustration of the four friends playing a lively ball game on "
            "the sunny colorful playground of their modern apartment building. Center-left, Beba (white gable-top "
            "milk carton with sky-blue top seal, diagonal sky-blue and pastel-pink stripes, pleated pastel-pink tutu, "
            "bare cream arms with NO shirt sleeves, white gloves with folded cuffs, white socks, pink-and-white sneakers) "
            "spins happily tapping a big colorful striped beach ball into the air. On the right, Laranjita (orange-top "
            "juice carton with green leaf on right, wavy belly stripe and orange slice emblem, short teal sleeves, "
            "bare cream hands with NO gloves, sporty teal smartwatch on her LEFT wrist ONLY, fitted teal 3/4 capri "
            "leggings — NEVER skirt or shorts — green-and-white sneakers) leaps energetically to catch the pass. "
            "Foreground left, Choco (shorter compact rectangular chocolate milk carton nestled directly into his "
            "navy-blue zip-up hoodie hood, wavy chocolate drip with two droplets on forehead, bent cream straw on "
            "top RIGHT, bare brown hands with NO gloves, dark-gray striped sweatpants, caramel sneakers) runs playfully "
            "glancing toward a wooden picnic table under a vine-covered pergola holding a woven picnic basket with "
            "red apples and bananas. Perched excitedly on the basket lid, small chunky parrot Gominha (100% solid "
            "opaque matte colors — raspberry-red head tuft, lemon-yellow chest, solid opaque rainbow wings, yellow beak) "
            "peeks inside with delighted sparkle. Background: colorful playground slide, lush garden shrubs, butterflies, "
            "bright modern apartment balconies, fluffy sunlit clouds."
        ),
    },
    {
        "id": "ep01_02_fazendinha",
        "story": 1,
        "title": "Bem-Vindos à Fazendinha Aurora!",
        "refs": [
            "ref_beba_phone.jpg",
            "ref_choco.jpg",
            "ref_laranjita.jpg",
            "ref_gominha.jpg",
            "ref_dona_clara.jpg",
            "ref_mimosa.jpg",
            "ref_bezerrinho.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Beba from ref_beba_phone, "
            "Choco from ref_choco, Laranjita from ref_laranjita, Gominha from ref_gominha, Dona Clara from "
            "ref_dona_clara, Mimosa from ref_mimosa, and the little calf from ref_bezerrinho), create a heartwarming "
            "1:1 square children's storybook illustration inside the sunny flower-dotted green pasture of Fazendinha "
            "Aurora. On the left, Dona Clara (tall 1.40x friendly golden corn cob character with face directly on "
            "stylized corn kernels, ZERO human features, green corn husks wrapping her torso, woven straw farm hat, "
            "pastel plaid shirt under blue denim overalls, brown farm boots) opens her arms warmly in welcome. "
            "Center-right, friendly spotted dairy cow Mimosa (white with soft charcoal spots, pink muzzle, sky-blue "
            "neck ribbon with golden bell, EXACTLY ONE single tail) leans sweetly toward Beba while her cute little "
            "spotted calf (EXACTLY ONE single tail) hops happily beside a wooden fence and daisies. Center, Beba "
            "(white gable-top milk carton, pleated pastel-pink tutu, bare arms with NO sleeves, white gloves with "
            "folded cuffs) pets Mimosa's muzzle with one gloved hand and lifts her sky-blue smartphone (with red "
            "strawberry sticker on the back) with the other. Choco (compact carton in navy zip-up hoodie, bent cream "
            "straw on top RIGHT, bare brown hands with NO gloves) gives a cheerful thumbs-up, Laranjita (orange-top "
            "juice carton with green leaf, short teal sleeves, bare hands with NO gloves, teal smartwatch on LEFT "
            "wrist ONLY, teal 3/4 capri leggings) waves joyfully, and opaque rainbow-winged parrot Gominha hovers "
            "above Mimosa's back. Background: cozy red country barn, golden yellow ipe trees, rolling green hills, "
            "sunny sky with warm clouds."
        ),
    },
    {
        "id": "ep01_03_dra_vittoria",
        "story": 1,
        "title": "A Dra. Vittoria e os Superpoderes",
        "refs": [
            "ref_dra_vittoria.jpg",
            "ref_beba.jpg",
            "ref_choco.jpg",
            "ref_gominha_stars.jpg",
            "ref_mimosa.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Dra. Vittoria from ref_dra_vittoria, "
            "Beba from ref_beba, Choco from ref_choco, Gominha with star eyes from ref_gominha_stars, and Mimosa "
            "from ref_mimosa — NOTE: Laranjita is NOT in this scene), create a bright, charming 1:1 square children's "
            "storybook illustration inside a sunny, clean farm veterinary laboratory with tiled pastel-blue walls, "
            "large windows showing green pasture outside, stainless shelves, and colorful friendly lab jars. "
            "Center-left, Dra. Vittoria (tall 1.40x white natural yogurt cup character with mint-blue horizontal band, "
            "face directly on the cup, ZERO human features, crisp white veterinarian lab coat, stethoscope around "
            "her shoulders, white gloves, mint-and-white sneakers) smiles warmly while holding a glowing digital "
            "tablet displaying colorful abstract icons (a bone icon, a heart icon, sparkles — ZERO text or letters) "
            "and gently checking gentle spotted cow Mimosa (white with charcoal spots, pink muzzle, sky-blue ribbon "
            "and golden bell, EXACTLY ONE tail) who smiles happily. Center-right, Beba (white gable-top milk carton, "
            "pleated pastel-pink tutu, bare arms with NO sleeves, white gloves with folded cuffs) claps excitedly. "
            "Foreground right, Choco (compact chocolate milk carton in navy zip-up hoodie, bent cream straw on top "
            "RIGHT, bare brown hands with NO gloves, dark-gray striped sweatpants) humorously flexes his arm while "
            "trying to lift a colorful empty plastic farm crate. Hovering over a clean glass pitcher of foamy white "
            "milk on the lab counter, small opaque rainbow parrot Gominha stares at the fluffy milk foam with huge "
            "sparkling star-shaped eyes. Warm sunlit lighting, cheerful colorful details everywhere."
        ),
    },
    {
        "id": "ep01_04_caminhao",
        "story": 1,
        "title": "A Garrafa Térmica Gigante",
        "refs": [
            "ref_dona_clara.jpg",
            "ref_beba.jpg",
            "ref_choco.jpg",
            "ref_laranjita.jpg",
            "ref_gominha.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Dona Clara from ref_dona_clara, "
            "Beba from ref_beba, Choco from ref_choco, Laranjita from ref_laranjita, and Gominha from ref_gominha), "
            "create an exciting 1:1 square children's storybook illustration in the sunny courtyard of Fazendinha "
            "Aurora. Dominating the upper-center background is a gleaming, cheerful white-and-sky-blue insulated milk "
            "tanker truck with a big shiny cylindrical chrome-and-white tank decorated with simple wave stripes and "
            "a cute blue milk-drop emblem (ZERO text or letters, empty stylized cab with ZERO human drivers), "
            "connected by a clean silver transfer hose to a cozy white dairy barn door. In the foreground courtyard, "
            "Dona Clara (tall 1.40x golden corn cob with green husks, straw hat, denim overalls, ZERO human features) "
            "gestures proudly toward the shiny tanker truck explaining how it works like a giant thermos on wheels. "
            "Laranjita (orange-top juice carton with green leaf on right, short teal sleeves, bare hands with NO "
            "gloves, teal smartwatch on LEFT wrist ONLY, teal 3/4 capri leggings) points up in awe with wide sparkling "
            "eyes. Beba (white gable-top milk carton, pleated pastel-pink tutu, bare arms with NO sleeves, white gloves) "
            "smiles proudly beside Choco (compact chocolate carton in navy hoodie, bent straw on top RIGHT, bare brown "
            "hands with NO gloves), who looks amazed with hands on his cheeks. Perched proudly on the truck's shiny "
            "side mirror, small opaque rainbow parrot Gominha puffs out his yellow chest ready for the road. "
            "Colorful farm wildflowers, wooden fences, rolling green hills, bright blue sky with soft clouds."
        ),
    },
    {
        "id": "ep01_05_reciclagem",
        "story": 1,
        "title": "Vida Nova na Reciclagem",
        "refs": ["ref_laranjita.jpg", "ref_beba.jpg", "ref_choco.jpg", "ref_gominha.jpg"],
        "prompt": (
            "Using the exact character designs from the attached reference images (Laranjita from ref_laranjita, "
            "Beba from ref_beba, Choco from ref_choco, and Gominha from ref_gominha), create a bright, joyful 1:1 "
            "square children's storybook illustration at a sunny eco-recycling corner right outside a colorful "
            "neighborhood market storefront (glass doors, striped awning, fruit display crates with strawberries "
            "and bananas visible, ZERO text on signs). Center-left, four vibrant selective-recycling bins stand "
            "neatly in a row — bright BLUE, GREEN, YELLOW, and RED — each featuring a clean white three-arrow "
            "recycling symbol (ZERO words). Leading proudly in the center, Laranjita (orange-top juice carton with "
            "green leaf on right, short teal sleeves, bare cream hands with NO gloves, sporty teal smartwatch on "
            "LEFT wrist ONLY, fitted teal 3/4 capri leggings, green-and-white sneakers) happily drops a neatly "
            "flattened rinsed empty milk carton into the bright BLUE recycling bin. Beside her on the right, Beba "
            "(white gable-top milk carton, pleated pastel-pink tutu, bare arms with NO sleeves, white gloves with "
            "folded cuffs) applauds warmly while Choco (compact chocolate milk carton in navy zip-up hoodie, bent "
            "cream straw on top RIGHT, bare brown hands with NO gloves, striped sweatpants) stands excitedly beside "
            "a mini shopping cart overflowing with bright red strawberries, yellow bananas, and oat jars. Perched "
            "proudly atop the blue recycling bin, small opaque rainbow parrot Gominha flaps his wings joyfully "
            "surrounded by tiny green leaf sparkles. Lush potted trees, warm golden afternoon sunlight."
        ),
    },
    {
        "id": "ep01_06_vitamina",
        "story": 1,
        "title": "Vitamina Turbinada ao Pôr do Sol",
        "refs": ["ref_beba.jpg", "ref_choco.jpg", "ref_laranjita.jpg", "ref_gominha_stars.jpg"],
        "prompt": (
            "Using the exact character designs from the attached reference images (Beba from ref_beba, Choco from "
            "ref_choco, Laranjita from ref_laranjita, and star-eyed Gominha from ref_gominha_stars), create a warm, "
            "magical 1:1 square children's storybook illustration on the cozy rooftop terrace of their apartment "
            "building at golden sunset. Glowing warm string lights hang across wooden pergola beams above potted "
            "plants, colorful flowers, and a dreamy orange-pink-gold sunset city skyline. Gathered happily around "
            "a sunlit wooden table holding a blender, a bowl of fresh red strawberries, yellow bananas, and oats, "
            "the friends raise tall frosty glasses of creamy pink strawberry smoothie (and a chocolate-swirled glass "
            "for Choco) in a joyful celebratory toast! Center-left, Beba (white gable-top milk carton, pleated "
            "pastel-pink tutu, bare arms with NO sleeves, white gloves with folded cuffs) beams raising her smoothie "
            "glass high. Left, Choco (compact chocolate carton in navy zip-up hoodie, bent cream straw on top RIGHT, "
            "bare brown hands with NO gloves) grins delightedly clinking his glass. Right, Laranjita (orange-top "
            "juice carton with green leaf on right, short teal sleeves, bare hands with NO gloves, teal smartwatch "
            "on LEFT wrist ONLY, teal 3/4 capri leggings) cheers brightly raising her pink smoothie. Hovering "
            "right over the middle of the table doing a joyful little flip, small opaque rainbow parrot Gominha "
            "has huge sparkling star-shaped eyes after tasting a drop of pink smoothie. Rich warm sunset palette."
        ),
    },
    # ===================== HISTÓRIA 2: O PLANO DO DOUTOR LIXEIRA =====================
    {
        "id": "ep02_01_ziguezague",
        "story": 2,
        "title": "Zigue-Zague no Playground!",
        "refs": [
            "ref_beba.jpg",
            "ref_choco.jpg",
            "ref_laranjita.jpg",
            "ref_gominha.jpg",
            "ref_doutor_lixeira.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Beba from ref_beba, Choco from "
            "ref_choco, Laranjita from ref_laranjita, Gominha from ref_gominha, and Doutor Lixeira from "
            "ref_doutor_lixeira), create an energetic 1:1 square children's storybook illustration on the colorful "
            "painted basketball court and playground of a sunny modern apartment building. Bright orange, yellow, "
            "and teal sports cones form a fun zigzag course across the court. Leading energetically on the right, "
            "Laranjita (orange-top juice carton with green leaf on right, short teal sleeves, bare hands with NO "
            "gloves, sporty teal smartwatch on LEFT wrist ONLY, fitted teal 3/4 capri leggings, green-and-white "
            "sneakers) sprints around a cone checking her smartwatch with a big smile. Center, Beba (white gable-top "
            "milk carton, pleated pastel-pink tutu, bare arms with NO sleeves, white gloves with folded cuffs) hops "
            "gracefully between cones. Left-center, Choco (compact chocolate carton in navy zip-up hoodie, bent "
            "cream straw on top RIGHT, bare brown hands with NO gloves, striped sweatpants) wobbles comically with "
            "arms out weaving around a cone. Up near the basketball hoop backboard, small opaque rainbow parrot "
            "Gominha bounces playfully through the air. In the bottom-right foreground peeking slyly out from "
            "behind a leafy flower planter, tall comical villain Doutor Lixeira (moss-green metallic cylindrical "
            "trash can with hinged lid propped halfway up, ZERO human face or skin — mischievous yellow eyes, "
            "arched eyebrows, thin curled mustache directly on can body, high-collar plum-purple lab coat, crooked "
            "rust-orange bow tie, dark purple gloves) spies on them through goofy cardboard binoculars. Sunny blue "
            "sky, cozy apartment balconies, lush trees."
        ),
    },
    {
        "id": "ep02_02_chegada_litty",
        "story": 2,
        "title": "Olá, Litty-chan!",
        "refs": ["ref_litty_chan.jpg", "ref_beba.jpg", "ref_choco.jpg", "ref_gominha.jpg"],
        "prompt": (
            "Using the exact character designs from the attached reference images (Litty-chan from ref_litty_chan, "
            "Beba from ref_beba, Choco from ref_choco, and Gominha from ref_gominha — NOTE: Laranjita is NOT in "
            "this scene), create a charming 1:1 square children's storybook illustration inside the bright sunlit "
            "modern apartment building lobby with patterned warm floor tiles, potted plants, and big glass doors "
            "looking onto the sunny playground. Center spotlight, new neighbor Litty-chan (stylish vertical "
            "pink-vanilla and mint striped diner milkshake cup with fluffy swirled cream whipped-cream dome on top, "
            "bright red cherry on top, pink-and-white striped straw tilted strictly to the LEFT, short-sleeve "
            "lavender bomber jacket, bare cream hands with NO gloves and NO smartwatch, relaxed mint jogger pants, "
            "white-and-lavender high-top sneakers) comically balances a wobbling stack of two cardboard moving boxes "
            "covered in colorful star and musical-note stickers (ZERO text or words), smiling in playful surprise. "
            "Around her on the floor sit colorful travel suitcases with star stickers and an open box showing her "
            "shiny white-and-lavender retro quad roller skates with mint wheels. Standing warmly by the open glass "
            "courtyard door waving happily to welcome her are Beba (white gable-top milk carton, pleated pink tutu, "
            "bare arms with NO sleeves, white gloves) and Choco (compact chocolate carton in navy hoodie, bent straw "
            "on top RIGHT, bare brown hands with NO gloves), while opaque rainbow parrot Gominha hovers curiously "
            "near Litty-chan's red cherry."
        ),
    },
    {
        "id": "ep02_03_oficina",
        "story": 2,
        "title": "A Oficina da Preguiça",
        "refs": ["ref_doutor_lixeira.jpg"],
        "prompt": (
            "Using the exact character design from the attached reference image (Doutor Lixeira from "
            "ref_doutor_lixeira — SOLO character, NO other characters), create a hilarious, super-detailed 1:1 "
            "square children's storybook illustration inside Doutor Lixeira's colorful cluttered secret basement "
            "workshop. In the center-left, comical villain Doutor Lixeira (tall 1.45x moss-green metallic cylindrical "
            "trash can with hinged lid popped open in comic shock on top, ZERO human face or skin — wide startled "
            "yellow eyes, bushy arched eyebrows, thin curled mustache directly on the can body, long high-collar "
            "plum-purple lab coat, crooked rust-orange bow tie, dark purple rubber gloves, dark gray boots) leaps "
            "in hilarious surprise with one boot stuck inside a shiny silver metal bucket because a big red vintage "
            "ringing alarm clock on the workbench just went off with cartoon vibration lines! Behind him on the "
            "right sits his goofy prized invention: the giant 'Super Magnet-Sofa of Laziness' — a plush purple "
            "overstuffed sofa mounted on chunky cart wheels with pillow-shaped loudspeakers, a big red horseshoe "
            "magnet on the front, and a steering wheel. Surrounding the workshop: towering stacks of colorful cozy "
            "cushions, coiled springs, toy remote controls, colorful gears, warm hanging workshop lamps, and a "
            "chalkboard showing simple chalk drawings of a crossed-out sneaker, a crossed-out apple, and a crowned "
            "sofa (ZERO text or words). Vibrant cozy whimsical lighting, zero scary vibe."
        ),
    },
    {
        "id": "ep02_04_patins",
        "story": 2,
        "title": "Show de Patins na Quadra!",
        "refs": [
            "ref_litty_chan.jpg",
            "ref_beba.jpg",
            "ref_choco.jpg",
            "ref_laranjita.jpg",
            "ref_gominha.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Litty-chan from ref_litty_chan, "
            "Beba from ref_beba, Choco from ref_choco, Laranjita from ref_laranjita, and Gominha from ref_gominha), "
            "create a dazzling, joyful 1:1 square children's storybook illustration on the sunny colorful basketball "
            "court of the apartment playground. Center stage, Litty-chan (pink-vanilla and mint striped diner "
            "milkshake cup, fluffy whipped-cream dome, red cherry on top, pink-and-white striped straw tilted to "
            "the LEFT, short-sleeve lavender bomber jacket, bare cream hands with NO gloves and NO smartwatch, "
            "relaxed mint jogger pants, white-and-lavender retro quad roller skates with mint wheels) glides in a "
            "graceful twirling spin across the painted court leaving whimsical pastel sparkles and motion swirls! "
            "Circling above her clapping his wings joyfully is small opaque rainbow parrot Gominha. Cheering from "
            "around the court: on the left, Beba (white gable-top milk carton, pleated pastel-pink tutu, bare arms "
            "with NO sleeves, white gloves) claps delightedly; on the right, Laranjita (orange-top juice carton with "
            "green leaf on right, short teal sleeves, bare hands with NO gloves, teal smartwatch on LEFT wrist ONLY, "
            "teal 3/4 capri leggings) raises both fists cheering excitedly; in the lower-left foreground, Choco "
            "(compact chocolate carton in navy hoodie, bent straw on top RIGHT, bare brown hands with NO gloves, "
            "striped sweatpants) laughs enthusiastically holding a basketball. Bright sunlit apartment buildings, "
            "basketball hoop, green trees, colorful bunting and golden afternoon light."
        ),
    },
    {
        "id": "ep02_05_sofa_ima",
        "story": 2,
        "title": "Ação Contra o Super Sofá-Imã!",
        "refs": [
            "ref_litty_chan.jpg",
            "ref_beba.jpg",
            "ref_choco.jpg",
            "ref_laranjita.jpg",
            "ref_gominha.jpg",
            "ref_doutor_lixeira.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Litty-chan from ref_litty_chan, "
            "Beba from ref_beba, Choco from ref_choco, Laranjita from ref_laranjita, Gominha from ref_gominha, "
            "and Doutor Lixeira from ref_doutor_lixeira), create an action-packed, hilarious 1:1 square children's "
            "storybook illustration of the grand teamwork climax in the sunny apartment playground! Center-left, "
            "the wacky purple wheeled 'Super Magnet-Sofa of Laziness' (plush purple sofa on chunky wheels with "
            "pillow-shaped speakers, a big red horseshoe magnet on front, colorful foam pillows flying in the air, "
            "and a GIANT bright RED round OFF button on the back) rolls dramatically while Doutor Lixeira "
            "(moss-green metallic cylindrical trash can, plum-purple lab coat, rust-orange bow tie, dark purple "
            "gloves, ZERO human face) sits at the steering wheel comically blinded because his metal lid just "
            "clanked down over his eyes as small opaque rainbow parrot Gominha bounces triumphantly off the top "
            "of his lid! Speeding heroically around the back of the sofa on her white-and-lavender retro roller "
            "skates, Litty-chan (striped milkshake cup, whipped cream, red cherry, straw tilted LEFT, lavender "
            "bomber jacket, bare hands with NO gloves, mint jogger pants) leaps forward pressing the GIANT red "
            "button! Left foreground, Choco (compact chocolate carton in navy hoodie, bent straw RIGHT, bare brown "
            "hands) holds onto a playground post laughing as the magnet tugs his shoelace; right midground, "
            "Laranjita (orange-top juice carton, green leaf, short teal sleeves, bare hands, teal smartwatch LEFT "
            "wrist ONLY, teal 3/4 capri leggings) leaps over flying cushions while Beba (white milk carton, pink "
            "tutu, bare arms, white gloves) points energetically cheering the team. Colorful confetti puffs and "
            "dynamic cartoon action lines!"
        ),
    },
    {
        "id": "ep02_06_milkshake",
        "story": 2,
        "title": "Milk-Shake Caseiro e Selfie!",
        "refs": [
            "ref_beba_phone.jpg",
            "ref_litty_chan.jpg",
            "ref_choco.jpg",
            "ref_laranjita.jpg",
            "ref_gominha_stars.jpg",
        ],
        "prompt": (
            "Using the exact character designs from the attached reference images (Beba from ref_beba_phone, "
            "Litty-chan from ref_litty_chan, Choco from ref_choco, Laranjita from ref_laranjita, and star-eyed "
            "Gominha from ref_gominha_stars), create a heartwarming 1:1 square children's storybook finale "
            "illustration at the sunlit basketball court bench during a glowing pink, orange, and golden sunset. "
            "All five friends celebrate together with frosty glasses of homemade strawberry and chocolate milkshakes "
            "topped with fluffy whipped cream, fresh strawberries, and reusable striped straws! Center-front, Beba "
            "(white gable-top milk carton, pleated pastel-pink tutu, bare arms with NO sleeves, white gloves with "
            "folded cuffs) holds out her sky-blue smartphone (with red strawberry sticker on the back) taking a "
            "joyful group selfie while smiling radiantly. Right beside her, Litty-chan (pink-vanilla and mint "
            "striped milkshake cup, whipped-cream dome, red cherry, straw tilted LEFT, lavender bomber jacket, "
            "bare cream hands with NO gloves and NO smartwatch, mint jogger pants, white-and-lavender retro roller "
            "skates) raises her pink milkshake glass beaming warmly. Left, Choco (compact chocolate carton in navy "
            "hoodie, bent straw on top RIGHT, bare brown hands with NO gloves, striped sweatpants) raises his "
            "creamy chocolate milkshake with a huge happy grin. Right, Laranjita (orange-top juice carton with green "
            "leaf, short teal sleeves, bare hands with NO gloves, teal smartwatch on LEFT wrist ONLY, teal 3/4 capri "
            "leggings) cheers happily raising her glass beside stacked colorful cones and a basketball. Hovering "
            "gleefully in the center above their heads with huge sparkling star-shaped eyes, small opaque rainbow "
            "parrot Gominha waves his rainbow wing. Glowing warm golden sunset sky, string lights, lush garden trees."
        ),
    },
]


def load_api_keys() -> list[str]:
    keys: list[str] = []
    # 1) Primeiro variáveis de ambiente já presentes
    for k, v in os.environ.items():
        if (k == "GEMINI_API_KEY" or re.fullmatch(r"GEMINI_API_KEY_\d+", k)) and v.strip():
            keys.append(v.strip())
    # 2) Também lê ../TurmaDaBeba/.env conforme autorizado pelo usuário
    env_file = TURMA_ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if (k == "GEMINI_API_KEY" or re.fullmatch(r"GEMINI_API_KEY_\d+", k)) and v:
                if v not in keys:
                    keys.append(v)
    return keys


def generate_one(scene: dict, api_keys: list[str], key_idx: int, force: bool = False) -> tuple[str, bool, str]:
    scene_id = scene["id"]
    raw_path = RAW_DIR / f"{scene_id}.png"
    webp_path = WEB_DIR / f"{scene_id}.webp"
    thumb_path = WEB_DIR / f"{scene_id}_thumb.webp"

    if raw_path.exists() and webp_path.exists() and thumb_path.exists() and not force:
        return scene_id, True, "already exists (skipped)"

    # Monta input multimodal: texto + referências de pose única
    input_parts: list[dict] = [
        {"type": "text", "text": scene["prompt"] + STYLE_SUFFIX}
    ]
    for ref_name in scene["refs"]:
        ref_path = REFS_DIR / ref_name
        if not ref_path.exists():
            return scene_id, False, f"missing ref: {ref_path}"
        img_b64 = base64.b64encode(ref_path.read_bytes()).decode("utf-8")
        mime = "image/jpeg" if ref_name.lower().endswith((".jpg", ".jpeg")) else "image/png"
        input_parts.append({"type": "image", "data": img_b64, "mime_type": mime})

    last_err = ""
    for attempt in range(len(api_keys) * 2):
        key = api_keys[(key_idx + attempt) % len(api_keys)]
        t0 = time.time()
        try:
            print(f"[{scene_id}] iniciando chamada ({MODEL_NAME}, 1K, refs={len(scene['refs'])}, key#{(key_idx + attempt) % len(api_keys) + 1})...", flush=True)
            client = genai.Client(api_key=key, http_options={"timeout": 90_000})
            interaction = client.interactions.create(
                model=MODEL_NAME,
                input=input_parts,
                response_format={
                    "type": "image",
                    "aspect_ratio": "1:1",
                    "image_size": "1K",
                },
            )
            out_img = interaction.output_image
            if not out_img or not out_img.data:
                raise RuntimeError(f"No output_image returned (status={getattr(interaction, 'status', None)}, text={getattr(interaction, 'output_text', '')[:120]})")

            img_bytes = base64.b64decode(out_img.data)
            img = Image.open(BytesIO(img_bytes)).convert("RGB")
            # Garante quadrado exato
            w, h = img.size
            if w != h:
                side = min(w, h)
                left = (w - side) // 2
                top = (h - side) // 2
                img = img.crop((left, top, left + side, top + side))

            RAW_DIR.mkdir(parents=True, exist_ok=True)
            WEB_DIR.mkdir(parents=True, exist_ok=True)

            img.save(raw_path, format="PNG")

            # Versão principal web: até 1024x1024 WebP leve e super nítida
            target_side = min(1024, img.size[0])
            web_img = img.resize((target_side, target_side), Image.Resampling.LANCZOS) if img.size[0] != target_side else img
            web_img.save(webp_path, format="WEBP", quality=86, method=6)

            # Miniatura para galeria: 480x480 WebP ultra-leve
            thumb_img = img.resize((480, 480), Image.Resampling.LANCZOS)
            thumb_img.save(thumb_path, format="WEBP", quality=82, method=6)

            kb = webp_path.stat().st_size / 1024
            tkb = thumb_path.stat().st_size / 1024
            dt = time.time() - t0
            return scene_id, True, f"ok in {dt:.1f}s ({img.size[0]}px raw -> {kb:.0f}KB webp, {tkb:.0f}KB thumb)"
        except Exception as exc:
            last_err = str(exc)
            print(f"[{scene_id}] tentativa {attempt + 1} falhou ({time.time() - t0:.1f}s): {last_err[:240]}", flush=True)
            time.sleep(2 + attempt * 2)

    return scene_id, False, f"FAILED: {last_err[:240]}"


def load_fal_key() -> str:
    if os.environ.get("FAL_KEY", "").strip():
        return os.environ["FAL_KEY"].strip()
    env_file = TURMA_ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "FAL_KEY":
                return v.strip().strip('"').strip("'")
    return ""


def save_outputs(img: Image.Image, raw_path: Path, webp_path: Path, thumb_path: Path) -> str:
    img = img.convert("RGB")
    w, h = img.size
    if w != h:
        side = min(w, h)
        left = (w - side) // 2
        top = (h - side) // 2
        img = img.crop((left, top, left + side, top + side))

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    WEB_DIR.mkdir(parents=True, exist_ok=True)

    img.save(raw_path, format="PNG")
    target_side = min(1024, img.size[0])
    web_img = img.resize((target_side, target_side), Image.Resampling.LANCZOS) if img.size[0] != target_side else img
    web_img.save(webp_path, format="WEBP", quality=86, method=6)

    thumb_img = img.resize((480, 480), Image.Resampling.LANCZOS)
    thumb_img.save(thumb_path, format="WEBP", quality=82, method=6)

    kb = webp_path.stat().st_size / 1024
    tkb = thumb_path.stat().st_size / 1024
    return f"{img.size[0]}px raw -> {kb:.0f}KB webp, {tkb:.0f}KB thumb"


def generate_one_fal(scene: dict, force: bool = False) -> tuple[str, bool, str]:
    scene_id = scene["id"]
    raw_path = RAW_DIR / f"{scene_id}.png"
    webp_path = WEB_DIR / f"{scene_id}.webp"
    thumb_path = WEB_DIR / f"{scene_id}_thumb.webp"

    if raw_path.exists() and webp_path.exists() and thumb_path.exists() and not force:
        return scene_id, True, "already exists (skipped)"

    t0 = time.time()
    urls = [fal_client.upload_file(str(REFS_DIR / fn)) for fn in scene["refs"]]
    prompt = scene["prompt"] + STYLE_SUFFIX
    last_err = ""
    for endpoint in ("fal-ai/nano-banana-pro/edit", "fal-ai/nano-banana/edit"):
        try:
            print(f"[{scene_id}] chamando {endpoint} com {len(urls)} refs...", flush=True)
            res = fal_client.subscribe(
                endpoint,
                arguments={
                    "prompt": prompt,
                    "image_urls": urls,
                    "aspect_ratio": "1:1",
                    "num_images": 1,
                    "output_format": "png",
                },
            )
            img_url = res["images"][0]["url"]
            data = urllib.request.urlopen(img_url, timeout=60).read()
            img = Image.open(BytesIO(data))
            info = save_outputs(img, raw_path, webp_path, thumb_path)
            return scene_id, True, f"ok via {endpoint} in {time.time() - t0:.1f}s ({info})"
        except Exception as exc:
            last_err = str(exc)
            print(f"[{scene_id}] {endpoint} falhou: {last_err[:220]}", flush=True)
    return scene_id, False, f"FAILED fal.ai: {last_err[:240]}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Gera imagens 1:1 para o Quebra-Cabeça Turma da Beba")
    parser.add_argument("--only", nargs="*", help="IDs específicos de cenas para gerar/regenerar")
    parser.add_argument("--force", action="store_true", help="Sobrescreve imagens existentes")
    parser.add_argument("--workers", type=int, default=3, help="Paralelismo (padrão: 3)")
    parser.add_argument("--backend", choices=("fal", "gemini"), default="fal", help="Backend (padrão: fal)")
    args = parser.parse_args()

    targets = SCENES
    if args.only:
        only_set = set(args.only)
        targets = [s for s in SCENES if s["id"] in only_set]
        if not targets:
            print(f"Nenhuma cena corresponde a: {args.only}", file=sys.stderr)
            return 1

    ok_count = 0
    if args.backend == "fal":
        fal_key = load_fal_key()
        if not fal_key:
            print("ERRO: FAL_KEY não encontrada em env ou ../TurmaDaBeba/.env", file=sys.stderr)
            return 1
        os.environ["FAL_KEY"] = fal_key
        print(f"Usando fal.ai (nano-banana-pro/edit) | Gerando {len(targets)} cenas...", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = {pool.submit(generate_one_fal, scene, args.force): scene["id"] for scene in targets}
            for fut in concurrent.futures.as_completed(futs):
                sid, ok, msg = fut.result()
                print(f"[{'OK' if ok else 'ERR'}] {sid}: {msg}", flush=True)
                if ok:
                    ok_count += 1
    else:
        api_keys = load_api_keys()
        if not api_keys:
            print("ERRO: Nenhuma GEMINI_API_KEY encontrada em env ou ../TurmaDaBeba/.env", file=sys.stderr)
            return 1
        print(f"Chaves Gemini carregadas: {len(api_keys)} | Modelo: {MODEL_NAME}", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = {
                pool.submit(generate_one, scene, api_keys, idx, args.force): scene["id"]
                for idx, scene in enumerate(targets)
            }
            for fut in concurrent.futures.as_completed(futs):
                sid, ok, msg = fut.result()
                print(f"[{'OK' if ok else 'ERR'}] {sid}: {msg}", flush=True)
                if ok:
                    ok_count += 1

    print(f"\nConcluído: {ok_count}/{len(targets)} cenas prontas em {WEB_DIR}", flush=True)
    return 0 if ok_count == len(targets) else 2


if __name__ == "__main__":
    raise SystemExit(main())
