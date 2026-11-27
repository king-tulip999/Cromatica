<div align="center">

<img src="screenshots/livrea-icon.png" width="88" alt="Livrea">

# Livrea

**Paint your iRacing car, saved straight into iRacing. One free Windows app.**

[![Download](https://img.shields.io/github/v/release/king-tulip999/Livrea?label=Download&style=for-the-badge&color=e0157a)](https://github.com/king-tulip999/Livrea/releases/latest)
&nbsp;
[![Discord](https://img.shields.io/badge/Discord-Velocita-5865f2?style=for-the-badge)](https://discord.gg/WeWs6spYep)
&nbsp;
![Windows 10 / 11](https://img.shields.io/badge/Windows-10%20%2F%2011-2b2b3a?style=for-the-badge)
&nbsp;
![Free](https://img.shields.io/badge/Free-no%20subscription-2b2b3a?style=for-the-badge)

</div>

<br>

A livery editor made for iRacing: it loads the car's paint template from iRacing, and every save lands in your iRacing paint folder, ready for the next session.

> Livrea used to be Velocita's Livery Shop. Racing in iRacing is **[Velocita](https://github.com/king-tulip999/Velocita)**; setting up the PC is **[Tecnica](https://github.com/king-tulip999/Tecnica)**. Each app works on its own.

<br>

## Painting

| Feature | What it does |
| --- | --- |
| **Shapes and text** | Boxes, circles, polygons and stars, slanted stripes, race numbers with a panel, text that arches or runs along a line, and your own shapes with the pen |
| **Brushes** | Brush, eraser, blur, smudge and clone, with flow and spacing, and pen pressure on a drawing tablet |
| **Fills** | Paint bucket, gradients and a panel fill that paints a whole panel of the car template in one click |
| **Selections** | Marquee, lasso and magic wand with feathered edges; painting then stays inside the selection |
| **Layers** | Groups, blend modes, clipping, locking, and shapes merged, cut or intersected |
| **Team colors** | Main, second and accent colors linked to every shape painted in them, so one change recolors the whole car |
| **Mirror** | A copy of a shape on the other side of the car, and a view of where it lands there |
| **Finish** | Matte, metallic or chrome painted straight onto the car, exported as the shine map iRacing uses |

## On the car

| Feature | What it does |
| --- | --- |
| **3D view** | Paint on the 3D car, or on the flat sheet and the car side by side, both editable. Car models download per car |
| **Guides** | Template wireframe, rulers, guide lines and a snapping grid, on the flat sheet and on the car |

## Your designs

| Feature | What it does |
| --- | --- |
| **Import** | PNG, JPG, SVG, TGA or a Photoshop file with every layer and group kept, by button, drag and drop or Ctrl+V. A plain background around a logo can be made see-through |
| **Versions** | Save, rename, duplicate, export and import versions of a design, each a file you can back up or move to another PC |
| **Trading Paints** | Livrea tells you when Trading Paints could replace your paint in a session |

<br>

## Getting started

1. **[Download](https://github.com/king-tulip999/Livrea/releases/latest)** `Livrea.exe`.
2. Run it. Windows will say it protected your PC: click **More info → Run anyway**.
3. Pick a few options on the setup screen and click **Get started**. If it runs from Downloads, the setup screen offers to move it to its own install folder.
4. Start a new design and pick your car: Livrea loads its paint template from iRacing.

> [!TIP]
> Livrea doesn't need administrator rights.

> [!NOTE]
> Painted in Velocita's Livery Shop before? The first start copies your designs and versions over. Velocita's folder is left as it was.

<br>

## Questions

<details>
<summary><b>Why does Windows warn me?</b></summary>
<br>

The exe isn't code-signed (certificates cost money every year). To check your copy, compare `Get-FileHash Livrea.exe` in PowerShell with the `.sha256` file on the release page. The built-in updater checks every download's signature before installing it.
</details>

<details>
<summary><b>Is it safe with anti-cheat?</b></summary>
<br>

Nothing is injected into iRacing: Livrea writes paint files into `Documents\iRacing\paint`, like any paint tool.
</details>

<details>
<summary><b>What does it send online?</b></summary>
<br>

An update check against GitHub releases (if you leave it on), iRacing's car templates when you load one, and the 3D car models you choose to download. No accounts, no telemetry. Your designs stay on your PC.
</details>

<details>
<summary><b>How do updates work?</b></summary>
<br>

Livrea checks for updates in Settings → Application → About and updates. **Install and restart** downloads, verifies and swaps the exe. Your designs and settings are kept.
</details>

<details>
<summary><b>How do I uninstall?</b></summary>
<br>

1. Turn off **Start with Windows** if you turned it on.
2. Quit from the tray.
3. Delete `Livrea.exe` and `%APPDATA%\Livrea` (this deletes your designs too: export the ones you want to keep first). Paints already saved into iRacing stay.
</details>

<details>
<summary><b>Credits</b></summary>
<br>

| What | Used for | License |
| --- | --- | --- |
| [.NET, WPF and Windows Forms](https://github.com/dotnet) (Microsoft) | The app framework | MIT |
| [WebView2](https://developer.microsoft.com/microsoft-edge/webview2) (Microsoft) | The paint editor's page | Microsoft |
| [Lucide](https://lucide.dev) | Icons (some adapted) | ISC |
| [Saira](https://github.com/Omnibus-Type/Saira) by Omnibus-Type | The app font and wordmark | SIL Open Font License 1.1 |
| [ag-psd](https://github.com/Agamnentzar/ag-psd) by Agamnentzar | Photoshop file import | MIT |
| [Google Fonts](https://fonts.google.com): Anton, Archivo Black, Barlow, Barlow Condensed, Bebas Neue, Kanit, Orbitron, Oswald, Racing Sans One, Russo One, Teko | Text on your car | SIL Open Font License 1.1 |
| [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | Hardware sensors (in the shared code) | MPL 2.0 |

Full license texts ship with the components (`Saira-OFL.txt` beside the fonts, and the editor's font and ag-psd licenses inside its files).
</details>

<br>

<sub>iRacing is a trademark of iRacing.com Motorsport Simulations, LLC. Trading Paints belongs to its owners. Livrea isn't affiliated with or endorsed by any of them.</sub>
