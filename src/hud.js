/* =======================
    USER INTERFACE (HUD)
======================= */

export function createHUD() {
    const hud = document.createElement('div');
    hud.id = 'control-hud';
    hud.style.position = 'absolute';
    hud.style.top = '40px';
    hud.style.left = '40px';
    hud.style.padding = '15px';
    hud.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
    hud.style.color = '#ffffff';
    hud.style.fontFamily = 'Arial, sans-serif';
    hud.style.borderRadius = '8px';
    hud.style.border = '1px solid #ffaa00';
    hud.style.pointerEvents = 'none';
    hud.style.zIndex = '100';

    hud.innerHTML = `
      <h2 style="margin: 0 0 10px 0; color: #ffaa00; font-size: 18px;">Ski Resort Controls</h2>
      
      <ul style="list-style: none; padding: 0; margin: 0; line-height: 1.6; font-size: 14px;">
        <li><strong>[Left Click]</strong> - Orbit</li>
        <li><strong>[Shift + Left Click]</strong> - Pan</li>
        <li><strong>[Scroll]</strong> - Zoom In/Out</li>
        
        <li style="margin-top: 10px; padding-top: 5px; border-top: 1px solid #444; color: #ffaa00; font-weight: bold;">Navigation</li>
        <li><strong>[H]</strong> - Jump to Hotel</li>
        <li><strong>[G]</strong> - Jump to Gateway</li>
        <li><strong>[R]</strong> - Reset Camera View</li>

        <li id="night-toggle-hint" style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #444;">
          <span style="color: #00ff00;">●</span> <strong>[N]</strong> - Switch to Night Mode
        </li>
      </ul>
    `;

    document.body.appendChild(hud);
    return hud;
}

export function updateHUD(hud, isNight) {
    const hint = hud.querySelector('#night-toggle-hint');
    const modeLabel = isNight ? "Day Mode" : "Night Mode";
    const color = isNight ? '#5555ff' : '#00ff00';
    hint.innerHTML = `<span style="color: ${color};">●</span> <strong>[N]</strong> - Switch to ${modeLabel}`;
}