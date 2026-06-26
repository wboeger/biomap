# Mapa interativo da biodiversidade do Brasil

Mapa de estados do Brasil que colore cada estado pela riqueza de espécies de
**animais, plantas e fungos**. Grupos podem ser combinados (busca simultânea) ou
vistos isoladamente (busca separada). Inclui:

- **Filtro por região** (Norte/Nordeste/Centro-Oeste/Sudeste/Sul).
- **Escala de cor** Absoluto / Log / Relativo — o modo *Relativo* normaliza cada grupo
  pelo seu próprio máximo, evitando que insetos (~50 mil spp) dominem a cor.
- **Busca de espécie** por nome popular (ex.: *arara-azul*) que destaca os estados de ocorrência.

## Conteúdo

| Arquivo | O que é |
|---|---|
| `index.html` | App **standalone** (1 arquivo, sem dependências). Dados e mapa embutidos. Abrir no navegador. |
| `react/BioMap.jsx` + `react/BioMap.css` | Mesmo app como **componente React** reutilizável `<BioMap/>`. |
| `data/br-states.geojson` | Fronteiras dos 27 estados (IBGE, simplificadas 3.3 MB → 72 KB). |
| `data/bio_data.json` | `{ data: { UF: { grupo: nº } }, nat: { grupo: nº } }` — espécies por estado (animais + plantas/fungos) e total nacional. |
| `data/species_index.json` | Índice de nomes populares p/ busca: `{ ufs, groups, d:[nome], g:[bitmask grupos], m:[bitmask estados] }` (~13 mil nomes). Embutido no `index.html`; o React busca por fetch. |

## Dados (reais, por estado)

Todos os 13 grupos têm distribuição **por estado** e colorem o mapa.

- **Animais — Fauna do Brasil** (mamíferos, aves, répteis, anfíbios, peixes, insetos,
  aracnídeos). Fonte: API REST `mv_planilha_extendida`, campo `locationID=BR-XX`
  (estados separados por `;`).
- **Plantas e Fungos — Flora e Funga do Brasil** (angiospermas, gimnospermas,
  samambaias e licófitas, briófitas, algas, fungos). Fonte: DwC-A do IPT, `locationID=BR-XX`.

Fonte: Instituto de Pesquisas Jardim Botânico do Rio de Janeiro (JBRJ). Contagens =
apenas nomes **aceitos**, posto de **espécie**. Acesso em 26/06/2026.

## Usar o componente React

```jsx
import BioMap from "./react/BioMap";

// busca br-states.geojson + bio_data.json + species_index.json de /data/ (dataBase="/data/")
<BioMap />

// ou passe os dados como props (sem fetch)
<BioMap geojson={geo} bio={bioData} species={speciesIndex} />
```

Sirva `data/` como estático (ou ajuste `dataBase`). Todo o CSS é escopado em `.biomap`.

## Atualizar os dados

`data/bio_data.json` é gerado de:
- **Fauna** — API `https://fauna.jbrj.gov.br/rest/mv_planilha_extendida`
  (`?select=class,locationID&taxonRank=eq.species&taxonomicStatus=eq.accepted`, paginado),
  mapeando `class`→grupo e cada `BR-XX` de `locationID`→estado.
- **Flora** — DwC-A `archive.do?r=lista_especies_flora_brasil` (`distribution.txt`,
  `locationID=BR-XX`; `taxonRank=ESPECIE`, `taxonomicStatus=NOME_ACEITO`).

`nat[grupo]` = nº de espécies com ≥1 estado registrado. Mantenha o formato e nada mais muda.
