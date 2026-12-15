import Foundation
import Vision
import CoreImage
import CoreGraphics
let args=CommandLine.arguments
func fail(_ text:String)->Never { FileHandle.standardError.write(Data((text+"\n").utf8));exit(1) }
guard args.count>=3,let width=Int(args[1]),let height=Int(args[2]),width>0,height>0,width<=8192,height<=8192 else {fail("Expected frame width and height")}
let count=width*height*4,context=CIContext(options:[.cacheIntermediates:false]),space=CGColorSpace(name:CGColorSpace.sRGB)!
var frame=0
while true {
 var input=Data()
 do {while input.count<count {guard let part=try FileHandle.standardInput.read(upToCount:count-input.count),!part.isEmpty else {break};input.append(part)}} catch {fail(error.localizedDescription)}
 if input.isEmpty {break};if input.count != count {fail("Incomplete source frame")}
 do {try autoreleasepool {
  let provider=CGDataProvider(data:input as CFData)!
  guard let image=CGImage(width:width,height:height,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:width*4,space:space,bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.last.rawValue),provider:provider,decode:nil,shouldInterpolate:false,intent:.defaultIntent) else {throw NSError(domain:"Cutout",code:1,userInfo:[NSLocalizedDescriptionKey:"Cannot read source frame"])}
  let handler=VNImageRequestHandler(cgImage:image,options:[:]),request=VNGenerateForegroundInstanceMaskRequest()
  try handler.perform([request])
  guard let observation=request.results?.first,!observation.allInstances.isEmpty else {throw NSError(domain:"Cutout",code:2,userInfo:[NSLocalizedDescriptionKey:"No foreground subject was detected"])}
  let buffer=try observation.generateScaledMaskForImage(forInstances:observation.allInstances,from:handler)
  let mask=CIImage(cvPixelBuffer:buffer),scaled=mask.transformed(by:CGAffineTransform(scaleX:CGFloat(width)/mask.extent.width,y:CGFloat(height)/mask.extent.height))
  var pixels=[UInt8](repeating:0,count:count)
  context.render(scaled,toBitmap:&pixels,rowBytes:width*4,bounds:CGRect(x:0,y:0,width:width,height:height),format:.RGBA8,colorSpace:space)
  // Match the decoded RGBA frame order.
  for y in 0..<height {for x in 0..<width {let i=(y*width+x)*4,mi=(y*width+x)*4;input[i+3]=UInt8(Int(input[i+3])*Int(pixels[mi])/255)}}
  FileHandle.standardOutput.write(input)
 }} catch {fail(error.localizedDescription)}
 frame+=1;FileHandle.standardError.write(Data(("FRAME \(frame)\n").utf8))
}
