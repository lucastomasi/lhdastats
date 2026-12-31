# Donaciones de Los Herederos de Alberdi

Archivo público de [ceneka.net/losherederosdealberdi](https://ceneka.net/losherederosdealberdi): ~49.100 donaciones, totales sin devoluciones, nube de palabras, fichas de donantes, palancoins (Streamlabs) y regalos de Kick por separado.

El sitio lee JSON estático (`data/donations.json` + `data/refunds.json`). **No hace falta ninguna variable de entorno** para el sitio público: el login queda apagado (`VITE_AUTH_ENABLED=false`).

## Actualizar el archivo

Las donaciones salen del listado público de Ceneka. Para traer las nuevas:

```bash
python3 scripts/ceneka/scrape.py
python3 scripts/ceneka/merge.py
```

`scrape.py` pide `https://ceneka.net/mp/apis/listarDonaciones.php?u=LosHerederosDeAlberdi&p={page}&limit=50` desde `p=0` (más recientes primero) hasta solaparse con el archivo actual, y vuelve a pedir la página 0 al final. `merge.py` agrega solo ids nuevos, deja intactas las filas anteriores y recalcula totales. Después hay que reconstruir el sitio.

Este repo es **Vite + TanStack Start** (Nitro). No es Next.js: no uses `next build`. El comando de producción es `npm run build`. En el VPS el preset es `node-server` (`NITRO_PRESET=node-server`).

## VPS (Docker)

Los votos de «la mejor donación» se guardan en SQLite, no en el JSON del archivo.

```bash
docker compose up -d --build
```

- El servicio escucha en el puerto `8080`.
- El volumen persistente se monta en `/var/lib/lhdastats`.
- La base se lee de `SQLITE_DB_PATH` (`/var/lib/lhdastats/lhdastats.sqlite` en el VPS).
- En desarrollo, si esa variable no está, se usa `.data/lhdastats.sqlite`.
- `vote-secret` queda en el mismo directorio que la base.
- Sin ese volumen, los votos se pierden al recrear el contenedor.
- No hace falta login ni `DATABASE_URL`.

Cada visitante vota una vez por donación (cookie + IP hasheada) y hay un tope de 30 votos cada 10 minutos por IP.

## Local

```bash
git clone https://github.com/lucastomasi/donaciones.git
cd donaciones
npm install
npm run build
npm run dev
```

- Node **20 o 22** (Vercel/Nitro corre la función en Node 22).
- Dev: [http://127.0.0.1:8080](http://127.0.0.1:8080).
- `npm run build` pide ~4 GB de heap por el JSON (~12 MB, ~40k filas). En máquinas chicas: `NODE_OPTIONS=--max-old-space-size=4096 npm run build`.

## Concentración

La sección **Quién sostiene el archivo** se recorta con parámetros propios (no pisan el buscador). Quedan en la URL para compartir. El botón **Valores por defecto** los saca y deja el resto.

| Clave | Default | Qué hace |
| --- | --- | --- |
| `cut` | `50,80` (omitido) | 1 a 4 porcentajes del monto acumulado |
| `tips` | `100,200,500,1000` | Montos típicos a contar |
| `upto` | `200` | Umbral inclusive de abajo |
| `over` | `5000` | Umbral inclusive de arriba |
| `reps` | `10` | Mínimo de aportes para recurrentes |
| `cwhen` | (todo el archivo) | `hoy`, `ayer`, `semana`, `mes`, `ultimo` o `YYYY-MM` |
| `cfrom` / `cto` | (vacío) | Rango de calendario, moneda civil ART |
| `ccur` | `ars` (omitido) | `ars` o `usd` |
| `cdev` | `out` (omitido) | Devoluciones: `out`, `in`, `only` |

Ejemplo: `/?cut=40,90&cwhen=2026-09&ccur=usd&upto=50&over=1000&reps=5`. Las tarjetas y sus desplegables se recalculan con ese recorte.

## Vercel (sitio 24/7)

Vercel **no importa Origin** (`origin.cursor.com`). Solo GitHub, GitLab o Bitbucket.

1. Entrá a [vercel.com/new](https://vercel.com/new) con tu cuenta.
2. **Import Project** → GitHub → `lucastomasi/donaciones` → rama `main`.
3. Framework Preset: **Other** (`vercel.json` ya fija los comandos).
4. Build & Output:
   - **Install command:** `npm install --no-audit --no-fund`
   - **Build command:** `NODE_OPTIONS=--max-old-space-size=4096 npm run build`
   - **Output directory:** vacío (Nitro escribe `.vercel/output`)
   - **Node.js version:** `22.x` (o `20.x`; ambos sirven)
5. Environment Variables: **ninguna**. No cargues `DATABASE_URL` ni keys de auth: el archivo no las usa y `DATABASE_URL` encendería Postgres/login.
6. Deploy. El URL queda tipo `https://donaciones-….vercel.app`.

Cada push a `main` vuelve a publicar.

## Origin (Cursor)

El draft de Origin de esta conversación es git privado de Cursor. **Vercel no se puede conectar a Origin.** Para dejar el sitio online hay que importar el repo de **GitHub** `lucastomasi/donaciones`. Si el código nuevo está solo en Origin, primero hay que pushearlo a GitHub y después Import Project.

## Limitaciones

- `data/donations.json` ~15 MB. El build no lo mete en el bundle de JS: se copia junto al servidor y se parsea una vez por instancia (en memoria).
- Los votos no van en ese JSON: el contenedor los escribe en `SQLITE_DB_PATH`.
- Hobby de Vercel: cold start + parseo del JSON tiene que entrar en el timeout de la función (suele alcanzar; el CSV completo de ~40k filas es lo más pesado).
- Kick se consulta en runtime con timeout de 4 s; si falla, el archivo igual carga.
## Parámetros de URL (home)

- Recorte global de estadísticas: `sw` (todo|hoy|ayer|semana|mes|ultimo|AAAA-MM), `sfrom`, `sto` (AAAA-MM-DD), `scur` (ars|usd).
- Concentración (hereda el recorte global salvo que se sobrescriba): `cut`, `tips`, `upto`, `over`, `reps`, `cwhen` (`todo` = sin fechas), `cfrom`, `cto`, `ccur`, `cdev`.
- Buscador: `q` (sin mayúsculas/acentos, `"frase"`, `-excluir`), `donor`, `min`/`max` (ARS), `minusd`/`maxusd`, `when`/`from`/`to`, `conduct`, `has` (link,youtube,vacio,privado), `dom` (sitio del link), `yt` (id de video), `dev` (in|out|only), `cur`, `sort` (reciente|antigua|mayor|menor|donante|aporte), `page`. `/api/export` acepta los mismos filtros.
- Cada desplegable de estadísticas carga su detalle bajo demanda (`getDrill`): aportes paginados de a 10, top donantes y link al buscador con el filtro equivalente.
