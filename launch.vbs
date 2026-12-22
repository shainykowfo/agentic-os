CreateObject("WScript.Shell").Run """" & Replace(WScript.ScriptFullName, "launch.vbs", "app.cmd") & """", 0, False
