# Genera build/icon.png (512x512) e build/icon.ico (16-256 px) per Electron.
# Uso: powershell -ExecutionPolicy Bypass -File scripts/make-icon.ps1

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path $PSScriptRoot -Parent
$outDir = Join-Path $root 'build'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $p = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $d = $r * 2
    $p.AddArc($x, $y, $d, $d, 180, 90)
    $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $p.CloseFigure()
    return $p
}

function New-IconBitmap([int]$size) {
    $bmp = [System.Drawing.Bitmap]::new($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    $s = $size / 512.0
    $g.ScaleTransform($s, $s)

    # Sfondo arrotondato con gradiente blu notte -> verde acqua.
    $bgPath = New-RoundedRectPath 8 8 496 496 96
    $bgBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new(20, 20),
        [System.Drawing.PointF]::new(492, 492),
        [System.Drawing.Color]::FromArgb(255, 6, 26, 37),
        [System.Drawing.Color]::FromArgb(255, 12, 74, 90))
    $g.FillPath($bgBrush, $bgPath)

    # Alone luminoso dietro la zattera.
    $glowPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $glowPath.AddEllipse(110, 120, 320, 320)
    $glow = [System.Drawing.Drawing2D.PathGradientBrush]::new($glowPath)
    $glow.CenterColor = [System.Drawing.Color]::FromArgb(70, 70, 210, 210)
    $glow.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 70, 210, 210))
    $g.FillPath($glow, $glowPath)

    # Sole in ottone.
    $sunRect = [System.Drawing.RectangleF]::new(352, 62, 92, 92)
    $sunBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new(352, 62),
        [System.Drawing.PointF]::new(444, 154),
        [System.Drawing.Color]::FromArgb(255, 245, 216, 144),
        [System.Drawing.Color]::FromArgb(255, 168, 118, 42))
    $g.FillEllipse($sunBrush, $sunRect)

    # Onde di fondo.
    $wavePen1 = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(120, 96, 208, 214), 12)
    $wavePen2 = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(70, 150, 232, 230), 7)
    $w1 = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $w1.AddBezier(40, 360, 150, 320, 250, 400, 472, 340)
    $g.DrawPath($wavePen1, $w1)
    $w2 = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $w2.AddBezier(20, 410, 140, 380, 320, 452, 496, 392)
    $g.DrawPath($wavePen2, $w2)

    # Ombra sotto la zattera.
    $shadow = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(90, 0, 0, 0))
    $g.FillEllipse($shadow, 84, 402, 344, 58)

    # Tronchi della zattera.
    $logYs = @(312, 362, 412)
    foreach ($y in $logYs) {
        $logPath = New-RoundedRectPath 88 $y 336 46 23
        $logBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
            [System.Drawing.PointF]::new(88, $y),
            [System.Drawing.PointF]::new(88, ($y + 46)),
            [System.Drawing.Color]::FromArgb(255, 158, 105, 57),
            [System.Drawing.Color]::FromArgb(255, 94, 56, 28))
        $g.FillPath($logBrush, $logPath)
        $edge = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(140, 58, 33, 16), 3)
        $g.DrawPath($edge, $logPath)
        $grain = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(90, 66, 38, 18), 2)
        $g.DrawLine($grain, 120, ($y + 16), 240, ($y + 16))
        $g.DrawLine($grain, 270, ($y + 30), 392, ($y + 30))
    }

    # Corda che lega i tronchi.
    $rope = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(230, 222, 190, 132), 9)
    $g.DrawLine($rope, 168, 300, 168, 464)
    $g.DrawLine($rope, 344, 300, 344, 464)

    # Albero e vela.
    $mast = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 74, 46, 24), 11)
    $g.DrawLine($mast, 262, 330, 262, 150)
    $sail = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $sail.AddPolygon(@(
        [System.Drawing.PointF]::new(268, 166),
        [System.Drawing.PointF]::new(402, 238),
        [System.Drawing.PointF]::new(268, 306)
    ))
    $sailBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new(268, 166),
        [System.Drawing.PointF]::new(390, 300),
        [System.Drawing.Color]::FromArgb(255, 250, 244, 224),
        [System.Drawing.Color]::FromArgb(255, 214, 198, 160))
    $g.FillPath($sailBrush, $sail)
    $sailEdge = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(160, 120, 104, 72), 3)
    $g.DrawPath($sailEdge, $sail)

    # Onda in primo piano che bagna lo scafo.
    $wavePen3 = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(150, 122, 226, 226), 10)
    $w3 = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $w3.AddBezier(60, 470, 180, 436, 330, 492, 460, 452)
    $g.DrawPath($wavePen3, $w3)

    $g.Dispose()
    return $bmp
}

# PNG 512x512
$png = New-IconBitmap 512
$pngPath = Join-Path $outDir 'icon.png'
$png.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
$png.Dispose()

# ICO multi-risoluzione con payload PNG (formato Vista+).
$sizes = @(16, 24, 32, 48, 64, 128, 256)
$images = @()
foreach ($sz in $sizes) {
    $bmp = New-IconBitmap $sz
    $ms = [System.IO.MemoryStream]::new()
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $images += ,@($sz, $ms.ToArray())
    $ms.Dispose()
    $bmp.Dispose()
}

$icoPath = Join-Path $outDir 'icon.ico'
$fs = [System.IO.File]::Create($icoPath)
$bw = [System.IO.BinaryWriter]::new($fs)
$bw.Write([UInt16]0)              # reserved
$bw.Write([UInt16]1)              # type = icon
$bw.Write([UInt16]$images.Count)  # image count

$offset = 6 + 16 * $images.Count
foreach ($img in $images) {
    $sz = $img[0]
    $bytes = $img[1]
    $dim = if ($sz -ge 256) { 0 } else { $sz }
    $bw.Write([Byte]$dim)
    $bw.Write([Byte]$dim)
    $bw.Write([Byte]0)            # palette
    $bw.Write([Byte]0)            # reserved
    $bw.Write([UInt16]1)          # planes
    $bw.Write([UInt16]32)         # bit depth
    $bw.Write([UInt32]$bytes.Length)
    $bw.Write([UInt32]$offset)
    $offset += $bytes.Length
}
foreach ($img in $images) { $bw.Write($img[1]) }
$bw.Flush()
$bw.Dispose()

Write-Host "Icone generate:"
Write-Host "  $pngPath"
Write-Host "  $icoPath"
