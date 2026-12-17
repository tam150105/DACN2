@echo off
echo Can chay file nay bang Run as administrator.
echo Chi cho phep Skin Lab 8502 tai 192.168.1.13 tu mang 192.168.1.x.
powershell.exe -NoProfile -Command "if (-not (Get-NetFirewallRule -Name 'DACN2-SkinLab-LAN-8502' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -Name 'DACN2-SkinLab-LAN-8502' -DisplayName 'DACN2 Skin Lab LAN 8502' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8502 -LocalAddress 192.168.1.13 -RemoteAddress 192.168.1.0/24 -InterfaceAlias Ethernet -Profile Any -ErrorAction Stop }"
pause
