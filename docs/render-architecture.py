"""Generate the self-contained architecture diagram source."""
from pathlib import Path
import re

DOCS = Path(__file__).resolve().parent


def icon(name: str, x: int, y: int, size: int = 40) -> str:
    source = (DOCS / 'icons' / f'{name}.svg').read_text()
    source = re.sub(r'<title>.*?</title>', '', source)
    return source.replace('<svg ', f'<svg x="{x}" y="{y}" width="{size}" height="{size}" aria-hidden="true" ', 1)


architecture = '''<svg width="1280" height="900" viewBox="0 0 1280 900" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="architecture-title architecture-desc">
<title id="architecture-title">Auth0 JWT authorizer webinar demo architecture</title>
<desc id="architecture-desc">A machine client gets an Auth0 access token for the webinar API audience. It can call either an API Gateway HTTP API or REST API with the bearer token. Both gateways validate the same issuer, audience, signature, expiry, and scopes before invoking one shared Lambda function. Rejected requests stop before Lambda.</desc>
<defs><style>text{fill:#183e36;font-family:Arial,Helvetica,sans-serif}.title{font-family:Georgia,serif;font-size:40px}.name{font-size:20px;font-weight:600}.body{font-size:16px}.tech{font-family:monospace;font-size:13px}.eyebrow{font-family:monospace;font-size:11px;letter-spacing:1.6px;fill:#53665c}.edge-label{font-family:monospace;font-size:11px;letter-spacing:.5px;fill:#265b47}.edge{fill:none;stroke:#265b47;stroke-width:2;marker-end:url(#arrow)}.return{stroke-dasharray:5 4}.node{fill:#fffdf5;stroke:#d9ddcc;stroke-width:1.5}</style><marker id="arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><path d="M0 0 8 3 0 6Z" fill="#265b47" /></marker></defs>
<rect width="1280" height="900" fill="#f8f5ec" />
<text x="48" y="44" class="eyebrow">AUTH0 + API GATEWAY / ARCHITECTURE / 01</text>
<text x="48" y="96" class="title">Little paws. Checked tokens.</text>
<text x="1232" y="92" text-anchor="end" class="tech">HTTP API versus REST API · JWT authorizers · CDK</text>

<rect x="384" y="130" width="520" height="626" rx="8" fill="#183e36" fill-opacity=".02" stroke="#53665c" stroke-dasharray="6 4" />
<rect x="488" y="136" width="220" height="18" fill="#f8f5ec" /><text x="598" y="149" text-anchor="middle" class="eyebrow">AWS / API SECURITY BOUNDARY</text>
<rect x="944" y="240" width="288" height="360" rx="8" fill="#183e36" fill-opacity=".02" stroke="#53665c" stroke-dasharray="6 4" />
<rect x="1012" y="246" width="154" height="18" fill="#f8f5ec" /><text x="1089" y="259" text-anchor="middle" class="eyebrow">AWS / COMPUTE</text>

<!-- Connectors precede nodes. -->
<path class="edge" d="M112 356V236" />
<path class="edge return" d="M208 236V356" />
<path class="edge" d="M272 414C330 414 336 285 414 285" />
<path class="edge" d="M272 450C330 450 336 525 414 525" />
<path class="edge return" d="M272 184H384" />
<path class="edge" d="M864 292C910 292 910 360 984 360" />
<path class="edge" d="M864 532C920 532 920 450 984 450" />
<path class="edge" d="M644 640V704" />

<rect x="44" y="266" width="136" height="22" fill="#f8f5ec" /><text x="112" y="281" text-anchor="middle" class="edge-label">CLIENT CREDENTIALS</text>
<rect x="224" y="266" width="104" height="22" fill="#f8f5ec" /><text x="276" y="281" text-anchor="middle" class="edge-label">ACCESS TOKEN</text>
<rect x="292" y="304" width="112" height="24" fill="#f8f5ec" /><text x="348" y="320" text-anchor="middle" class="edge-label">BEARER CALL</text>
<rect x="286" y="152" width="84" height="22" fill="#f8f5ec" /><text x="328" y="167" text-anchor="middle" class="edge-label">JWKS/RS256</text>
<rect x="878" y="292" width="82" height="24" fill="#f8f5ec" /><text x="919" y="308" text-anchor="middle" class="edge-label">ACCEPTED</text>
<rect x="878" y="502" width="82" height="24" fill="#f8f5ec" /><text x="919" y="518" text-anchor="middle" class="edge-label">ACCEPTED</text>
<rect x="668" y="660" width="100" height="24" fill="#f8f5ec" /><text x="718" y="676" text-anchor="middle" class="edge-label">401 OR 403</text>

<rect class="node" x="48" y="116" width="224" height="120" rx="6" />
{{AUTH0}}<text x="120" y="156" class="name">Auth0</text>
<text x="68" y="190" class="tech">iss: demo-showcase</text><text x="68" y="214" class="tech">aud: reinvent-webinar-api</text>

<rect class="node" x="48" y="356" width="224" height="150" rx="6" />
<g transform="translate(68 414)" fill="none" stroke="#183e36" stroke-width="2"><rect x="0" y="0" width="32" height="22" rx="2" /><path d="M-4 28h40M10 22v6m12-6v6" /></g>
<text x="116" y="432" class="name">M2M client</text><text x="68" y="464" class="body">curl · scripts · console</text><text x="68" y="490" class="tech">client credentials grant</text>

{{HTTP_GATEWAY}}<text x="492" y="184" class="name">API Gateway HTTP API</text>
<rect class="node" x="424" y="204" width="440" height="196" rx="6" />
<text x="444" y="232" class="name">Simpler / lower-cost default</text>
<text x="444" y="260" class="tech">GET /public · no authorizer</text>
<text x="444" y="286" class="tech">GET /auth/context · valid JWT</text>
<text x="444" y="312" class="tech">GET /items · read:items</text>
<text x="444" y="338" class="tech">POST /items · write:items</text>
<text x="444" y="372" class="body">High-level HttpJwtAuthorizer construct.</text>

{{REST_GATEWAY}}<text x="492" y="424" class="name">API Gateway REST API</text>
<rect x="424" y="444" width="440" height="196" rx="6" fill="#eeefdf" stroke="#265b47" stroke-width="2" />
<text x="444" y="472" class="name">Feature-rich API management surface</text>
<text x="444" y="500" class="tech">type: JWT · identitySource Authorization</text>
<text x="444" y="526" class="tech">issuer · audiences · RS256</text>
<text x="444" y="552" class="tech">method scopes: read:items / write:items</text>
<text x="444" y="578" class="tech">usage plans · API keys · validation · caching</text>
<text x="444" y="612" class="body">New native JWT authorizer release.</text>

<rect class="node" x="984" y="304" width="224" height="232" rx="6" />{{LAMBDA}}
<text x="1056" y="340" class="name">Lambda handler</text><text x="1004" y="376" class="tech">Node.js 22 · shared router</text><text x="1004" y="410" class="body">Reads validated claims from</text><text x="1004" y="436" class="tech">requestContext.authorizer</text><text x="1004" y="470" class="body">Stateless otter inventory;</text><text x="1004" y="496" class="body">no database required.</text>

<rect x="424" y="704" width="440" height="88" rx="6" fill="#f4e5d7" stroke="#d67742" stroke-width="2" />
<text x="444" y="736" class="name">Rejected before Lambda</text><text x="444" y="764" class="body">401 invalid/missing token · 403 missing scope</text>
<text x="912" y="704" class="body">The security decision is visible</text><text x="912" y="732" class="body">without application code running.</text>
<text x="48" y="560" class="body">The same token contract protects both</text><text x="48" y="588" class="body">gateway types. The comparison is cost</text><text x="48" y="616" class="body">and simplicity versus feature depth.</text>

<path d="M48 830H1232" stroke="#d9ddcc" />
<text x="48" y="858" class="tech">→ request</text><text x="180" y="858" class="tech">⇢ token / metadata / rejection</text><text x="520" y="858" class="tech">CDK provisions both API Gateway front doors, Lambda, routes and authorizers.</text>
<text x="48" y="886" class="eyebrow">CORS CONTROLS BROWSER ACCESS. JWT AUTHORIZATION CONTROLS API ACCESS.</text>
</svg>'''

for placeholder, name, x, y, size in [
    ('AUTH0', 'auth0', 68, 132, 36),
    ('HTTP_GATEWAY', 'api-gateway', 424, 156, 34),
    ('REST_GATEWAY', 'api-gateway', 424, 396, 34),
    ('LAMBDA', 'lambda', 1004, 320, 36),
]:
    architecture = architecture.replace('{{' + placeholder + '}}', icon(name, x, y, size))

page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Auth0 JWT authorizer demo architecture</title><style>
:root{{--paper:#f8f5ec;--ink:#183e36;--muted:#53665c;--accent:#d67742}}
*{{box-sizing:border-box}}html,body{{margin:0;overflow:hidden;scrollbar-width:none;background:var(--paper);color:var(--ink);font-family:Arial,Helvetica,sans-serif}}::-webkit-scrollbar{{display:none}}
.frame{{max-width:100%;min-width:0}}.diagram-container{{width:100%;overflow-x:auto}}
.diagram-container>svg{{width:100%;min-width:1280px;display:block}}
svg text{{fill:#183e36;font-family:Arial,Helvetica,sans-serif}}.title{{font-family:Georgia,serif;font-size:40px}}
.name{{font-size:20px;font-weight:600}}.body{{font-size:16px}}.tech{{font-family:monospace;font-size:13px}}
.eyebrow{{font-family:monospace;font-size:11px;letter-spacing:1.6px;fill:#53665c}}
.edge-label{{font-family:monospace;font-size:11px;letter-spacing:.5px;fill:#265b47}}
.edge{{fill:none;stroke:#265b47;stroke-width:2;marker-end:url(#arrow)}}
.return{{stroke-dasharray:5 4}}.node{{fill:#fffdf5;stroke:#d9ddcc;stroke-width:1.5}}
@media print{{.diagram-container{{overflow-x:visible}}.diagram-container>svg{{min-width:0}}}}
</style></head><body><main class="frame"><div class="diagram-container">{architecture}</div></main></body></html>'''

(DOCS / 'architecture.html').write_text(page)
(DOCS / 'architecture.svg').write_text(architecture)
print('Generated docs/architecture.html and docs/architecture.svg')
