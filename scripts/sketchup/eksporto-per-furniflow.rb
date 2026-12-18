# FurniFlow: exports every .skp file in a folder as .obj (with textures), ready for conversion to .glb.
#
# Usage (SketchUp 2021 or newer):
#   1. Window > Ruby Console.
#   2. Paste this file into the console (or: load "C:/path/eksporto-per-furniflow.rb") and press Enter.
#   3. Pick the folder with the .skp files. Exports go to its "furniflow_obj" subfolder.
#
# Units: meters, Y axis up (as FurniFlow expects: 1000 mm = 1 unit).
# Files are opened one by one; save your work before running it.

require "fileutils"

module FurniFlowExport
  OPTIONS = {
    triangulated_faces: true,
    doublesided_faces: false,
    edges: false,
    texture_maps: true,
    swap_yz: true,
    units: "meter",
    selectionset_only: false,
  }.freeze

  def self.run
    dir = UI.select_directory(title: "Zgjidh folderin me skedarët .skp")
    return puts("U anulua.") unless dir

    out = File.join(dir, "furniflow_obj")
    FileUtils.mkdir_p(out)
    files = Dir.glob(File.join(dir, "*.skp")).sort
    ok = []
    failed = []

    files.each_with_index do |path, i|
      name = File.basename(path, ".skp")
      puts "[#{i + 1}/#{files.size}] #{name}"
      begin
        Sketchup.open_file(path)
        target = File.join(out, name, "#{name}.obj")
        FileUtils.mkdir_p(File.dirname(target))
        if Sketchup.active_model.export(target, OPTIONS)
          ok << name
        else
          failed << name
        end
      rescue StandardError => e
        failed << "#{name} (#{e.message})"
      end
    end

    puts "\nGati: #{ok.size} u eksportuan në #{out}"
    puts "Dështuan: #{failed.join(', ')}" unless failed.empty?
    UI.messagebox("FurniFlow: #{ok.size} nga #{files.size} skedarë u eksportuan.\nFolderi: #{out}\n\nKompreso folderin \"furniflow_obj\" dhe dërgoje.")
  end
end

FurniFlowExport.run
