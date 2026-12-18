' Second Brain 3D - inicia servidor.py sem janela (segundo plano).
' Uso: duplo clique. Para iniciar com o Windows, ponha um atalho deste arquivo
'      em shell:startup (Win+R, digite shell:startup).
' Rede local (celular): troque LAN por "--lan" na linha abaixo.
' Parar: segundo-plano-parar.bat
Const LAN = "--lan"   ' "" = so neste PC | "--lan" = tambem na rede local

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = pasta
' 0 = janela oculta; False = nao espera terminar
sh.Run "pythonw servidor.py " & LAN, 0, False
' Abre o app no navegador (janela de app no Edge; padrao se nao houver)
WScript.Sleep 1500
sh.Run "msedge --app=http://127.0.0.1:8765/index.html", 1, False
