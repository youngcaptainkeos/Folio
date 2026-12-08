# Troubleshoot Folio Nearby

Open **Nearby → Having trouble connecting?** in desktop Folio to see instructions for your computer and the port selected for your transfer.

## Check the connection

- Put the phone and computer on the same Wi-Fi or hotspot. Guest Wi-Fi may block connections between devices.
- Start a transfer on the computer before scanning. Keep desktop Folio running until the transfer completes.
- If the pairing code expired, start a fresh transfer and scan its new code.
- Nearby uses TCP port **38221** by default. If something already uses it, close the other Folio instance or enter a different port under **Nearby → Connection settings → Fixed port**. Start a new transfer to apply the change.
- The listener checks below work while a transfer is waiting for your phone. If you use a different port, substitute it for `38221` in the commands. Replace `PHONE_IP` with the IPv4 address shown in your phone’s Wi-Fi details before adding a firewall rule.

## Linux

Check the listener in Terminal.

```sh
ss -ltn 'sport = :38221'
```

If you use UFW, choose **Nearby → Connection settings → Allow this phone through UFW** and approve the administrator prompt. You can also add the rule in Terminal.

```sh
sudo ufw status
sudo ufw allow in proto tcp from PHONE_IP to any port 38221 comment 'Folio Nearby'
```

[Ubuntu UFW documentation](https://manpages.ubuntu.com/manpages/noble/man8/ufw.8.html)

## Windows

Check the listener in PowerShell.

```powershell
Get-NetTCPConnection -LocalPort 38221 -State Listen
```

Use the **Private** profile on your trusted home network. If Windows Defender Firewall blocks the transfer, open PowerShell as administrator and add a rule for the phone.

```powershell
New-NetFirewallRule -DisplayName "Folio Nearby 38221" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 38221 -Profile Private -RemoteAddress "PHONE_IP"
```

[Microsoft firewall documentation](https://learn.microsoft.com/en-us/powershell/module/netsecurity/new-netfirewallrule)

## macOS

Check the listener in Terminal.

```sh
lsof -nP -iTCP:38221 -sTCP:LISTEN
```

In **System Settings → Network → Firewall → Options**, add Folio or set it to **Allow incoming connections**. If macOS asks for access to your local network, allow Folio under **Privacy & Security → Local Network**.

[Apple firewall documentation](https://support.apple.com/guide/mac-help/change-firewall-settings-on-mac-mh11783/mac)
